/**
 * Every table that is mirrored to the cloud. SQLite triggers (migration 002) enqueue a row in
 * sync_outbox on any insert, update or delete, so no feature can forget to sync its changes.
 * Not mirrored on purpose: settings (holds the PIN hash and cloud login) and open carts.
 */
export const SYNCED_TABLES = [
  'workers',
  'categories',
  'fridges',
  'products',
  'presentations',
  'suppliers',
  'purchases',
  'batches',
  'inventory_adjustments',
  'customers',
  'sales',
  'sale_items',
  'sale_item_batches',
  'payments',
  'fiado_ledger',
  'orders',
  'order_items',
  'cash_cuts',
  'cash_movements',
  'audit_log',
] as const;

export type SyncedTable = (typeof SYNCED_TABLES)[number];

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

function triggerSql(table: SyncedTable): string {
  const enqueue = (row: 'NEW' | 'OLD', op: 'UPSERT' | 'DELETE') =>
    `INSERT INTO sync_outbox (table_name, record_id, op, payload, status, created_at)
     VALUES ('${table}', ${row}.id, '${op}', '{}', 'pending', ${NOW});`;
  return `
    CREATE TRIGGER IF NOT EXISTS trg_sync_${table}_insert AFTER INSERT ON ${table}
    BEGIN ${enqueue('NEW', 'UPSERT')} END;
    CREATE TRIGGER IF NOT EXISTS trg_sync_${table}_update AFTER UPDATE ON ${table}
    BEGIN ${enqueue('NEW', 'UPSERT')} END;
    CREATE TRIGGER IF NOT EXISTS trg_sync_${table}_delete AFTER DELETE ON ${table}
    BEGIN ${enqueue('OLD', 'DELETE')} END;`;
}

export const SYNC_TRIGGERS_SQL = SYNCED_TABLES.map(triggerSql).join('\n');

/** Queues every existing row, so connecting (or changing) the cloud uploads the full history. */
export const ENQUEUE_EVERYTHING_SQL = SYNCED_TABLES.map(
  (table) => `
    INSERT INTO sync_outbox (table_name, record_id, op, payload, status, created_at)
    SELECT '${table}', id, 'UPSERT', '{}', 'pending', ${NOW} FROM ${table};`,
).join('\n');
