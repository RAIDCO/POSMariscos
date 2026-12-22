import path from 'node:path';
import type Database from 'better-sqlite3';
import type { IdGenPort } from '../../../application/ports';
import type { AuditLogDto, HealthStatusDto } from '../../../application/types';
import { getCloudSyncStatusDto, type SecretCipher } from '../../sync/cloud-credentials';

export interface DbContext {
  readonly db: Database.Database;
  readonly idGen: IdGenPort;
  readonly terminalId: string;
  readonly terminalName: string;
  readonly backupDir?: string | undefined;
  /** Protects the cloud password on disk. */
  readonly cipher?: SecretCipher | undefined;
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
         COUNT(DISTINCT CASE WHEN status = 'pending' THEN table_name || ':' || record_id END) AS pending_count,
         MIN(CASE WHEN status = 'pending' THEN created_at ELSE NULL END) AS oldest_pending
       FROM sync_outbox`,
    )
    .get() as {
    pending_count: number;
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
