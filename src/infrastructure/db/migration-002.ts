import { ENQUEUE_EVERYTHING_SQL, SYNC_TRIGGERS_SQL } from './synced-tables';

/**
 * Fridges, product icons, cash in/out of the drawer and trigger-based cloud sync.
 *
 * products.max_days_in_stock and batches.expires_at are no longer used by the app (expiry
 * warnings were removed), but the columns stay: dropping them would destroy data for no gain.
 */
export const MIGRATION_002_SQL = `
  CREATE TABLE fridges (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );
  INSERT INTO fridges (id, name, sort_order, active, updated_at) VALUES
    (lower(hex(randomblob(16))), 'Refri 1', 1, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    (lower(hex(randomblob(16))), 'Refri 2', 2, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    (lower(hex(randomblob(16))), 'Refri 3', 3, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

  ALTER TABLE products ADD COLUMN fridge_id TEXT REFERENCES fridges(id);
  ALTER TABLE products ADD COLUMN icon TEXT;
  ALTER TABLE presentations ADD COLUMN active INTEGER NOT NULL DEFAULT 1;

  CREATE TABLE cash_movements (
    id TEXT PRIMARY KEY,
    cash_cut_id TEXT NOT NULL REFERENCES cash_cuts(id),
    direction TEXT NOT NULL CHECK (direction IN ('in','out')),
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    concept TEXT NOT NULL,
    worker_id TEXT REFERENCES workers(id),
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_cash_movements_cut ON cash_movements(cash_cut_id);
  ALTER TABLE cash_cuts ADD COLUMN expected_card_cents INTEGER NOT NULL DEFAULT 0;

  CREATE INDEX IF NOT EXISTS idx_batches_received ON batches(received_at);
  CREATE INDEX IF NOT EXISTS idx_adjustments_created ON inventory_adjustments(created_at);

  -- The old outbox marked rows as "synced" even when no cloud existed. Start clean and queue
  -- every row once; uploads are idempotent, so repeating one is harmless.
  DROP TABLE IF EXISTS cloud_replica_state;
  DELETE FROM sync_outbox;
  CREATE INDEX IF NOT EXISTS idx_outbox_pending ON sync_outbox(id) WHERE status = 'pending';
  ${SYNC_TRIGGERS_SQL}
  ${ENQUEUE_EVERYTHING_SQL}

  -- Databases created before this version always started with sample data.
  INSERT OR IGNORE INTO settings (key, value, updated_at)
  SELECT 'demo_data', '1', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE EXISTS (SELECT 1 FROM fiado_ledger WHERE id = 'seed-fiado-1');
`;
