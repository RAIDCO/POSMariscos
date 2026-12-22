import type {
  CloudConnectionTestResultDto,
  CloudSyncStatusDto,
} from '../../../application/types';
import {
  type FetchLike,
  maskSecretKey,
  pushRowsToSupabase,
  readCloudSyncCredentials,
  saveCloudSyncCredentials,
  testSupabaseConnection,
} from '../../sync/supabase-sync-client';
import {
  type DbContext,
  listPendingOutboxRows,
  markOutboxRowsSynced,
  recordAudit,
  syncPendingOutbox,
} from './outbox-audit-helper';

export async function syncPendingOutboxWithCloud(
  ctx: DbContext,
  nowIso: string,
  fetchFn: FetchLike = fetch,
): Promise<{ syncedCount: number; mode: 'supabase_live' | 'local_replica'; error?: string }> {
  const creds = readCloudSyncCredentials(ctx.db);
  if (!creds.supabaseUrl || !creds.supabaseKey) {
    const localRes = syncPendingOutbox(ctx, nowIso);
    return { syncedCount: localRes.syncedCount, mode: 'local_replica' };
  }

  const pending = listPendingOutboxRows(ctx);
  if (pending.length === 0) {
    return { syncedCount: 0, mode: 'supabase_live' };
  }

  const pushRes = await pushRowsToSupabase(
    creds.supabaseUrl,
    creds.supabaseKey,
    ctx.terminalId,
    pending,
    nowIso,
    fetchFn,
  );

  const setLastError = (message: string) =>
    ctx.db
      .prepare(
        `INSERT INTO settings (key, value, updated_at)
         VALUES ('last_cloud_sync_error', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(message, nowIso);

  if (!pushRes.ok) {
    const errMsg = pushRes.error ?? 'Error de red al conectar con Supabase';
    const bump = ctx.db.prepare(
      `UPDATE sync_outbox SET retry_count = retry_count + 1, last_error = ? WHERE id = ? AND status = 'pending'`,
    );
    ctx.db.transaction(() => {
      for (const row of pending) bump.run(errMsg, row.id);
    })();
    setLastError(errMsg);
    return { syncedCount: 0, mode: 'supabase_live', error: errMsg };
  }

  // Only the rows that were actually sent are marked; anything enqueued meanwhile stays pending.
  const syncedCount = markOutboxRowsSynced(ctx, pending, nowIso);
  setLastError('');
  return { syncedCount, mode: 'supabase_live' };
}

export function configureCloudSync(
  ctx: DbContext,
  supabaseUrl: string | null,
  supabaseAnonKey: string | null,
  workerId: string,
  nowIso: string,
): CloudSyncStatusDto {
  const status = saveCloudSyncCredentials(ctx.db, supabaseUrl, supabaseAnonKey, nowIso);
  recordAudit(ctx, {
    action: 'configure_cloud_sync',
    entity: 'settings',
    entityId: 'supabase_sync',
    workerId,
    pinUsed: true,
    detail: {
      configured: status.configured,
      supabaseUrl: status.supabaseUrl,
      maskedApiKey: maskSecretKey(supabaseAnonKey),
    },
    nowIso,
  });
  return status;
}

export function testCloudConnection(
  ctx: DbContext,
  fetchFn?: FetchLike,
): Promise<CloudConnectionTestResultDto> {
  return testSupabaseConnection(ctx.db, fetchFn);
}

