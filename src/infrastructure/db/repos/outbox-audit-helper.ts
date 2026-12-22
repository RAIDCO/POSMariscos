import path from 'node:path';
import type Database from 'better-sqlite3';
import type { IdGenPort } from '../../../application/ports';
import type { AuditLogDto, HealthStatusDto } from '../../../application/types';
import { getCloudSyncStatusDto } from '../../sync/supabase-sync-client';

export {
  configureCloudSync,
  syncPendingOutboxWithCloud,
  testCloudConnection,
} from './cloud-sync-repo';

export interface DbContext {
  readonly db: Database.Database;
  readonly idGen: IdGenPort;
  readonly terminalId: string;
  readonly terminalName: string;
  readonly backupDir?: string | undefined;
}

export function enqueueOutbox(
  ctx: DbContext,
  tableName: string,
  recordId: string,
  op: 'UPSERT' | 'VOID',
  payload: unknown,
  nowIso: string,
): void {
  ctx.db
    .prepare(
      `INSERT INTO sync_outbox (table_name, record_id, op, payload, status, created_at)
       VALUES (?, ?, ?, ?, 'pending', ?)`,
    )
    .run(tableName, recordId, op, JSON.stringify(payload), nowIso);
}

export function recordAudit(
  ctx: DbContext,
  entry: {
    action: string;
    entity: string | null;
    entityId: string | null;
    workerId: string | null;
    pinUsed: boolean;
    detail: Record<string, unknown>;
    nowIso: string;
  },
): void {
  ctx.db
    .prepare(
      `INSERT INTO audit_log (
         id, action, entity, entity_id, worker_id, terminal_id,
         pin_used, detail_json, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      ctx.idGen.nextId(),
      entry.action,
      entry.entity,
      entry.entityId,
      entry.workerId,
      ctx.terminalId,
      entry.pinUsed ? 1 : 0,
      JSON.stringify(entry.detail),
      entry.nowIso,
    );
}

export function listAuditLogs(ctx: DbContext, limit = 50): AuditLogDto[] {
  const rows = ctx.db
    .prepare(
      `SELECT id, action, entity, entity_id, worker_id, terminal_id,
              pin_used, detail_json, created_at
       FROM audit_log
       ORDER BY rowid DESC LIMIT ?`,
    )
    .all(limit) as {
    id: string;
    action: string;
    entity: string | null;
    entity_id: string | null;
    worker_id: string | null;
    terminal_id: string | null;
    pin_used: number;
    detail_json: string | null;
    created_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    entity: r.entity,
    entityId: r.entity_id,
    workerId: r.worker_id,
    terminalId: r.terminal_id,
    pinUsed: r.pin_used === 1,
    detailJson: r.detail_json,
    createdAt: r.created_at,
  }));
}

export function getHealthStatus(
  ctx: DbContext,
  printerStatus: 'ready' | 'simulated' | 'error',
): HealthStatusDto {
  const counts = ctx.db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_count,
         COALESCE(SUM(CASE WHEN status = 'synced' THEN 1 ELSE 0 END), 0) AS synced_count,
         COALESCE(SUM(CASE WHEN status = 'dead' THEN 1 ELSE 0 END), 0) AS dead_count,
         MIN(CASE WHEN status = 'pending' THEN created_at ELSE NULL END) AS oldest_pending
       FROM sync_outbox`,
    )
    .get() as {
    pending_count: number;
    synced_count: number;
    dead_count: number;
    oldest_pending: string | null;
  };

  const backupSetting = ctx.db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get('last_backup_at') as { value: string } | undefined;

  return {
    dbOk: true,
    terminalId: ctx.terminalId,
    terminalName: ctx.terminalName,
    pendingOutboxCount: counts.pending_count,
    syncedOutboxCount: counts.synced_count,
    deadOutboxCount: counts.dead_count,
    oldestPendingAt: counts.oldest_pending,
    lastBackupAt: backupSetting ? backupSetting.value : null,
    printerStatus,
    cloudSync: getCloudSyncStatusDto(ctx.db),
  };
}

export function createBackup(
  ctx: DbContext,
  nowIso: string,
): { backupPath: string; createdAt: string } {
  const safeStamp = nowIso.replace(/[:.]/g, '-');
  const targetPath = ctx.backupDir
    ? path.join(ctx.backupDir, `mariscos-backup-${safeStamp}.db`)
    : `mariscos-backup-${safeStamp}.db`;

  if (ctx.backupDir) {
    ctx.db.prepare('VACUUM INTO ?').run(targetPath);
  }

  ctx.db
    .prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('last_backup_at', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(nowIso, nowIso);

  return { backupPath: targetPath, createdAt: nowIso };
}

export function applyOutboxRowIdempotently(
  ctx: DbContext,
  row: { table_name: string; record_id: string; op: string; payload: string },
  nowIso: string,
): void {
  ctx.db.exec(`
    CREATE TABLE IF NOT EXISTS cloud_replica_state (
      table_name TEXT NOT NULL,
      record_id TEXT NOT NULL,
      op TEXT NOT NULL,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (table_name, record_id)
    );
  `);
  ctx.db
    .prepare(
      `INSERT INTO cloud_replica_state (table_name, record_id, op, payload, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(table_name, record_id) DO UPDATE SET
         op = excluded.op,
         payload = excluded.payload,
         updated_at = excluded.updated_at`,
    )
    .run(row.table_name, row.record_id, row.op, row.payload, nowIso);
}

export interface OutboxRow {
  id: number;
  table_name: string;
  record_id: string;
  op: string;
  payload: string;
}

export function listPendingOutboxRows(ctx: DbContext): OutboxRow[] {
  return ctx.db
    .prepare(
      `SELECT id, table_name, record_id, op, payload
       FROM sync_outbox
       WHERE status = 'pending'
       ORDER BY id ASC`,
    )
    .all() as OutboxRow[];
}

/**
 * Marks exactly these rows as synced. Rows enqueued after the batch was read (for example a
 * sale cobrada while the upload was in flight) stay pending for the next run.
 */
export function markOutboxRowsSynced(ctx: DbContext, rows: readonly OutboxRow[], nowIso: string): number {
  const run = ctx.db.transaction((): number => {
    let count = 0;
    for (const row of rows) {
      applyOutboxRowIdempotently(ctx, row, nowIso);
      count += ctx.db
        .prepare(`UPDATE sync_outbox SET status = 'synced', synced_at = ? WHERE id = ? AND status = 'pending'`)
        .run(nowIso, row.id).changes;
    }
    ctx.db
      .prepare(
        `INSERT INTO settings (key, value, updated_at)
         VALUES ('last_cloud_sync_at', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(nowIso, nowIso);
    return count;
  });
  return run();
}

/** Local-replica sync (no cloud configured): applies every pending row to cloud_replica_state. */
export function syncPendingOutbox(ctx: DbContext, nowIso: string): { syncedCount: number } {
  return { syncedCount: markOutboxRowsSynced(ctx, listPendingOutboxRows(ctx), nowIso) };
}
