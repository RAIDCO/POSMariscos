import path from 'node:path';
import type Database from 'better-sqlite3';
import { MIGRATION_002_SQL } from './migration-002';
import { keepGuessedIcons, MIGRATION_003_SQL } from './migration-003';

export interface Migration {
  version: number;
  name: string;
  sql: string;
  /** What SQL alone cannot say, in the same transaction. */
  after?: (db: Database.Database) => void;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: '001_initial_mariscos_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS terminals (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        barcode TEXT UNIQUE,
        category_id TEXT REFERENCES categories(id),
        base_unit TEXT NOT NULL CHECK (base_unit IN ('kg','piece')),
        retail_price_cents INTEGER NOT NULL CHECK (retail_price_cents >= 0),
        wholesale_price_cents INTEGER NOT NULL CHECK (wholesale_price_cents >= 0),
        min_stock_milli INTEGER NOT NULL DEFAULT 0,
        max_days_in_stock INTEGER,
        fast_key INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS presentations (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        qty_milli INTEGER,
        barcode TEXT UNIQUE,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS purchases (
        id TEXT PRIMARY KEY,
        supplier_id TEXT REFERENCES suppliers(id),
        purchased_at TEXT NOT NULL,
        total_cost_cents INTEGER NOT NULL CHECK (total_cost_cents >= 0),
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS batches (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL REFERENCES products(id),
        purchase_id TEXT REFERENCES purchases(id),
        presentation_id TEXT REFERENCES presentations(id),
        received_at TEXT NOT NULL,
        expires_at TEXT,
        initial_qty_milli INTEGER NOT NULL CHECK (initial_qty_milli > 0),
        remaining_qty_milli INTEGER NOT NULL,
        cost_total_cents INTEGER NOT NULL CHECK (cost_total_cents >= 0),
        updated_at TEXT NOT NULL,
        CHECK (remaining_qty_milli >= 0 AND remaining_qty_milli <= initial_qty_milli)
      );
      CREATE INDEX IF NOT EXISTS idx_batches_fifo
        ON batches(product_id, received_at)
        WHERE remaining_qty_milli > 0;

      CREATE TABLE IF NOT EXISTS inventory_adjustments (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL REFERENCES products(id),
        batch_id TEXT REFERENCES batches(id),
        qty_delta_milli INTEGER NOT NULL,
        reason TEXT NOT NULL CHECK (reason IN ('home_use','shrinkage','count_fix','other')),
        note TEXT,
        worker_id TEXT REFERENCES workers(id),
        terminal_id TEXT REFERENCES terminals(id),
        pin_used INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT,
        always_wholesale INTEGER NOT NULL DEFAULT 0,
        fiado_balance_cents INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sales (
        id TEXT PRIMARY KEY,
        terminal_id TEXT NOT NULL REFERENCES terminals(id),
        folio INTEGER NOT NULL,
        worker_id TEXT NOT NULL REFERENCES workers(id),
        customer_id TEXT REFERENCES customers(id),
        price_list TEXT NOT NULL CHECK (price_list IN ('retail','wholesale')),
        total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
        status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','voided')),
        voided_reason TEXT,
        voided_at TEXT,
        replaces_sale_id TEXT REFERENCES sales(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (terminal_id, folio)
      );
      CREATE INDEX IF NOT EXISTS idx_sales_created ON sales(created_at);

      CREATE TABLE IF NOT EXISTS fiado_ledger (
        id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL REFERENCES customers(id),
        sale_id TEXT REFERENCES sales(id),
        kind TEXT NOT NULL CHECK (kind IN ('charge','payment','adjustment')),
        amount_cents INTEGER NOT NULL,
        method TEXT CHECK (method IN ('cash','transfer','card')),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_fiado_customer ON fiado_ledger(customer_id);

      CREATE TABLE IF NOT EXISTS carts (
        id TEXT PRIMARY KEY,
        worker_id TEXT NOT NULL REFERENCES workers(id),
        customer_id TEXT REFERENCES customers(id),
        price_list TEXT NOT NULL DEFAULT 'retail' CHECK (price_list IN ('retail','wholesale')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cart_items (
        id TEXT PRIMARY KEY,
        cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id),
        presentation_id TEXT REFERENCES presentations(id),
        qty_milli INTEGER NOT NULL CHECK (qty_milli > 0),
        unit_price_override_cents INTEGER
      );

      CREATE TABLE IF NOT EXISTS sale_items (
        id TEXT PRIMARY KEY,
        sale_id TEXT NOT NULL REFERENCES sales(id),
        product_id TEXT NOT NULL REFERENCES products(id),
        presentation_id TEXT REFERENCES presentations(id),
        qty_milli INTEGER NOT NULL CHECK (qty_milli > 0),
        unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
        line_total_cents INTEGER NOT NULL CHECK (line_total_cents >= 0)
      );
      CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);

      CREATE TABLE IF NOT EXISTS sale_item_batches (
        id TEXT PRIMARY KEY,
        sale_item_id TEXT NOT NULL REFERENCES sale_items(id),
        batch_id TEXT NOT NULL REFERENCES batches(id),
        qty_milli INTEGER NOT NULL CHECK (qty_milli > 0),
        unit_cost_cents_per_unit INTEGER NOT NULL CHECK (unit_cost_cents_per_unit >= 0)
      );
      CREATE INDEX IF NOT EXISTS idx_sale_item_batches_item ON sale_item_batches(sale_item_id);

      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        sale_id TEXT NOT NULL REFERENCES sales(id),
        method TEXT NOT NULL CHECK (method IN ('cash','transfer','card','fiado')),
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_payments_sale ON payments(sale_id);

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        customer_id TEXT REFERENCES customers(id),
        due_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','cancelled')),
        note TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id),
        qty_milli INTEGER NOT NULL CHECK (qty_milli > 0)
      );

      CREATE TABLE IF NOT EXISTS cash_cuts (
        id TEXT PRIMARY KEY,
        terminal_id TEXT REFERENCES terminals(id),
        worker_id TEXT REFERENCES workers(id),
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
        opened_at TEXT NOT NULL,
        closed_at TEXT,
        opening_cash_cents INTEGER NOT NULL DEFAULT 0,
        counted_cash_cents INTEGER,
        expected_cash_cents INTEGER NOT NULL DEFAULT 0,
        expected_transfer_cents INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_log (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        entity TEXT,
        entity_id TEXT,
        worker_id TEXT,
        terminal_id TEXT,
        pin_used INTEGER NOT NULL DEFAULT 0,
        detail_json TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_update
      BEFORE UPDATE ON audit_log
      BEGIN
        SELECT RAISE(ABORT, 'audit_log is append-only');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_delete
      BEFORE DELETE ON audit_log
      BEGIN
        SELECT RAISE(ABORT, 'audit_log is append-only');
      END;

      CREATE TABLE IF NOT EXISTS sync_outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        op TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','synced','dead')),
        retry_count INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        created_at TEXT NOT NULL,
        synced_at TEXT
      );
    `,
  },
  {
    version: 2,
    name: '002_fridges_cash_movements_sync_triggers',
    sql: MIGRATION_002_SQL,
  },
  {
    version: 3,
    name: '003_product_photos_category_order',
    sql: MIGRATION_003_SQL,
    after: keepGuessedIcons,
  },
];

export function configureConnectionAndMigrate(
  db: Database.Database,
  nowIso: string,
  backupDir?: string | undefined,
): void {
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set<number>(
    (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map(
      (r) => r.version,
    ),
  );

  const pending = MIGRATIONS.filter((m) => !applied.has(m.version));
  if (pending.length > 0 && applied.size > 0 && backupDir) {
    // An existing store is about to change shape: keep a copy of it exactly as it was.
    const stamp = nowIso.replace(/[:.]/g, '-');
    db.prepare('VACUUM INTO ?').run(path.join(backupDir, `antes-de-actualizar-${stamp}.db`));
  }

  for (const m of pending) {
    const runMigration = db.transaction(() => {
      db.exec(m.sql);
      m.after?.(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        m.version,
        nowIso,
      );
    });
    runMigration();
  }
}

