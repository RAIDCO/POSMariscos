import type {
  CloudConnectionTestResultDto,
  CloudSyncStatusDto,
  SyncResultDto,
} from '../../../application/types';
import {
  isCloudReady,
  isServiceRoleKey,
  plainTextCipher,
  readCloudCredentials,
  readCloudSettings,
  saveCloudCredentials,
  setLastSyncResult,
  setSetting,
} from '../../sync/cloud-credentials';
import {
  checkCloud,
  type CloudEvent,
  type FetchLike,
  forgetCloudSession,
  pushEvents,
} from '../../sync/supabase-client';
import { ENQUEUE_EVERYTHING_SQL, SYNCED_TABLES } from '../synced-tables';
import { type DbContext, recordAudit } from './outbox-audit-helper';

/** Records per request. Big enough for a full history upload, small enough for a slow connection. */
const RECORDS_PER_REQUEST = 300;
const KEEP_SYNCED_DAYS = 30;

interface PendingRecord {
  table_name: string;
  record_id: string;
  last_id: number;
}

const knownTables = new Set<string>(SYNCED_TABLES);

/**
 * One entry per record, however many times it changed. Postgres rejects an upsert that names the
 * same record twice, so sending the raw queue would get the sync stuck forever.
 */
function nextPendingRecords(ctx: DbContext, untilId: number): PendingRecord[] {
  return ctx.db
    .prepare(
      `SELECT table_name, record_id, MAX(id) AS last_id
       FROM sync_outbox
       WHERE status = 'pending' AND id <= ?
       GROUP BY table_name, record_id
       ORDER BY MIN(id) ASC
       LIMIT ?`,
    )
    .all(untilId, RECORDS_PER_REQUEST) as PendingRecord[];
}

/** Sends the row as it is right now, so the cloud always ends up with the latest version. */
function toCloudEvent(ctx: DbContext, record: PendingRecord, nowIso: string): CloudEvent {
  const row = knownTables.has(record.table_name)
    ? (ctx.db.prepare(`SELECT * FROM ${record.table_name} WHERE id = ?`).get(record.record_id) as
        | Record<string, unknown>
        | undefined)
    : undefined;
  return {
    table_name: record.table_name,
    record_id: record.record_id,
    terminal_id: ctx.terminalId,
    op: row ? 'UPSERT' : 'DELETE',
    payload: row ?? {},
    updated_at: nowIso,
  };
}

/** Only what was actually sent is marked; a change made meanwhile has a higher id and stays pending. */
function markSent(ctx: DbContext, records: readonly PendingRecord[], nowIso: string): void {
  const mark = ctx.db.prepare(
    `UPDATE sync_outbox SET status = 'synced', synced_at = ?, last_error = NULL
     WHERE status = 'pending' AND table_name = ? AND record_id = ? AND id <= ?`,
  );
  ctx.db.transaction(() => {
    for (const r of records) mark.run(nowIso, r.table_name, r.record_id, r.last_id);
  })();
}

function markFailed(ctx: DbContext, records: readonly PendingRecord[], error: string): void {
  const mark = ctx.db.prepare(
    `UPDATE sync_outbox SET retry_count = retry_count + 1, last_error = ?
     WHERE status = 'pending' AND table_name = ? AND record_id = ? AND id <= ?`,
  );
  ctx.db.transaction(() => {
    for (const r of records) mark.run(error, r.table_name, r.record_id, r.last_id);
  })();
}

const running = new WeakMap<DbContext['db'], Promise<SyncResultDto>>();

/** The timer and the "Subir ahora" button can coincide; the second one joins the first. */
export function syncPendingOutboxWithCloud(
  ctx: DbContext,
  nowIso: string,
  fetchFn: FetchLike = fetch,
): Promise<SyncResultDto> {
  const current = running.get(ctx.db);
  if (current) return current;
  const run = syncAllPending(ctx, nowIso, fetchFn).finally(() => running.delete(ctx.db));
  running.set(ctx.db, run);
  return run;
}

async function syncAllPending(
  ctx: DbContext,
  nowIso: string,
  fetchFn: FetchLike,
): Promise<SyncResultDto> {
  const creds = await readCloudCredentials(ctx.db, ctx.cipher);
  // Without a cloud nothing is marked: everything waits, and goes up the day it is connected.
  if (!isCloudReady(creds)) return { syncedCount: 0, mode: 'not_configured' };

  let syncedCount = 0;
  // What is pending now; changes that arrive while uploading wait for the next run.
  const { until } = ctx.db
    .prepare(`SELECT COALESCE(MAX(id), 0) AS until FROM sync_outbox WHERE status = 'pending'`)
    .get() as { until: number };

  for (;;) {
    const records = nextPendingRecords(ctx, until);
    if (records.length === 0) break;

    const events = records.map((r) => toCloudEvent(ctx, r, nowIso));
    const res = await pushEvents(creds, events, fetchFn);
    if (!res.ok) {
      markFailed(ctx, records, res.error);
      setLastSyncResult(ctx.db, { error: res.error }, nowIso);
      return { syncedCount, mode: 'supabase_live', error: res.error };
    }
    markSent(ctx, records, nowIso);
    syncedCount += records.length;
  }

  setLastSyncResult(ctx.db, { syncedAt: nowIso }, nowIso);
  const keepFrom = new Date(Date.parse(nowIso) - KEEP_SYNCED_DAYS * 86_400_000).toISOString();
  ctx.db.prepare(`DELETE FROM sync_outbox WHERE status = 'synced' AND synced_at < ?`).run(keepFrom);
  return { syncedCount, mode: 'supabase_live' };
}

/** Keeps the queue small while there is no cloud: only the last change of each record matters. */
export function compactOutbox(ctx: DbContext): void {
  ctx.db.exec(`
    DELETE FROM sync_outbox
    WHERE status = 'pending' AND id NOT IN (
      SELECT MAX(id) FROM sync_outbox WHERE status = 'pending' GROUP BY table_name, record_id
    );`);
}

export async function configureCloudSync(
  ctx: DbContext,
  input: {
    supabaseUrl: string | null;
    supabaseAnonKey: string | null;
    email?: string | null | undefined;
    password?: string | null | undefined;
    workerId: string;
  },
  nowIso: string,
): Promise<CloudSyncStatusDto> {
  if (input.supabaseAnonKey && isServiceRoleKey(input.supabaseAnonKey)) {
    throw new Error('Secret Supabase key is not allowed');
  }
  // Windows takes a moment to encrypt; from here on everything is saved in one go.
  const storedPassword = input.password
    ? await (ctx.cipher ?? plainTextCipher).encrypt(input.password)
    : null;
  const before = readCloudSettings(ctx.db);
  forgetCloudSession(before);
  const status = saveCloudCredentials(
    ctx.db,
    {
      supabaseUrl: input.supabaseUrl,
      supabaseKey: input.supabaseAnonKey,
      email: input.email,
      storedPassword,
    },
    nowIso,
  );
  forgetCloudSession(readCloudSettings(ctx.db));

  if (status.configured && status.supabaseUrl) {
    // Remembered apart from the address, so disconnecting in between does not hide the change.
    const last = ctx.db.prepare(`SELECT value FROM settings WHERE key = 'cloud_history_url'`).get() as
      | { value: string }
      | undefined;
    const historyUrl = last?.value ?? before.supabaseUrl;
    if (historyUrl && historyUrl !== status.supabaseUrl) {
      // A different project starts empty, so it needs the whole history, not just what is new.
      ctx.db.transaction(() => {
        ctx.db.exec('DELETE FROM sync_outbox;');
        ctx.db.exec(ENQUEUE_EVERYTHING_SQL);
      })();
    }
    setSetting(ctx.db, 'cloud_history_url', status.supabaseUrl, nowIso);
  }

  recordAudit(ctx, {
    action: 'configure_cloud_sync',
    entity: 'settings',
    entityId: 'supabase_sync',
    workerId: input.workerId,
    pinUsed: true,
    detail: {
      configured: status.configured,
      supabaseUrl: status.supabaseUrl,
      maskedApiKey: status.maskedApiKey,
      passwordChanged: Boolean(input.password),
    },
    nowIso,
  });
  return status;
}

export async function testCloudConnection(
  ctx: DbContext,
  fetchFn: FetchLike = fetch,
): Promise<CloudConnectionTestResultDto> {
  const creds = await readCloudCredentials(ctx.db, ctx.cipher);
  if (!isCloudReady(creds)) {
    return {
      ok: false,
      mode: 'not_configured',
      latencyMs: 0,
      message:
        creds.supabaseUrl || creds.supabaseKey
          ? 'Falta la dirección, la llave o la cuenta de la tienda. Todo sigue guardado en esta computadora.'
          : 'Todavía no hay nube conectada. Todo se guarda en esta computadora.',
    };
  }
  const start = Date.now();
  const res = await checkCloud(creds, fetchFn);
  const latencyMs = Math.max(1, Date.now() - start);
  return {
    ok: res.ok,
    mode: 'supabase_live',
    latencyMs,
    message: res.ok ? 'Conexión correcta. Las ventas ya se pueden subir.' : res.error,
  };
}
