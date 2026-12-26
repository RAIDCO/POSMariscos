# Mariscos POS — Spec v1

## Stack
- Electron + React + TypeScript + Tailwind + shadcn/ui
- Local DB: SQLite (`better-sqlite3`, WAL, `PRAGMA foreign_keys=ON` on every connection) — source of truth per terminal
- Cloud: Supabase (Postgres) — backup, owner dashboard, future multi-business
- Sync: outbox table + background worker (PowerSync if it gets complicated)
- Hardware: barcode scanner (keyboard mode), ESC/POS ticket printer, cash drawer through the printer, serial scale. Each one is connected and tested in Ajustes (one-time choices in Ajustes, Instalación). Card terminal later.

## Out of scope (v1)
Invoicing (CFDI), card terminal integration, multiple wholesale tiers.

## Money & units rules
- Money = **integer centavos**. Quantities = **integer milli-units** for everything (1 kg = 1000 milli-units = 1000 g; 1 piece = 1000 milli-units). One integer scale, no floats.
- One rounding function (`roundHalfUp`), one place, tested. Rounding happens per sale line: `line_total = round(qty_milli * unit_price_cents / 1000)`.
- Timestamps: UTC ISO-8601 in DB, displayed in `America/Mexico_City`.
- IDs: UUIDs (offline-safe).

## Features

### Sales
- Worker tabs (default 4, configurable). Each tab = one worker's open cart, persisted in SQLite.
- Per-cart price list toggle: Retail / Wholesale (reprices all lines).
- Customers can be flagged "always wholesale".
- Sell by kg, piece, or presentation (box).
- Payments: cash, transfer, mixed. Card later.
- Fiado: no credit limit, ledger per customer, partial payments, statement.
- Fast-key grid, search, barcode. Ticket print optional.

### Products & inventory
- Base unit per product: `kg` or `piece`. Presentations (e.g. "Box 12 kg") with fixed or variable quantity.
- Purchases: by weight, box (fixed), box (variable real weight), piece. Each creates a batch; cost per unit is derived.
- Retail and wholesale price per product.
- Inventory adjustments anytime with a reason.
- No expiry dates and no aging warnings. Every entry and exit is logged automatically with its date and time; no screen lists them.
- A product needs only a name; everything else can stay empty.
- One list (Productos) to add, take out, price and edit.

### Management
- Sold and earned by period, every sale with its ticket, cash drawer open/close with money in and out, automatic backups. Owner phone view later.

### Security (owner passcode, no normal login)
The program opens on Vender alone. The owner types a passcode and their sections appear until they leave, ten idle minutes pass or the program closes (see ADR-20).
- The session lives in the **main process**: every RPC method is marked `anyone` or `owner` in `METHOD_ACCESS`, and the dispatcher refuses the second kind while nobody is inside.
- Passcode verified in the **main process** only. Slow hash (argon2/bcrypt) + salt; lockout/backoff after N failures; attempts audit-logged.
- Every sensitive action -> `audit_log` (JSON before/after, worker, terminal) or it does not happen. `audit_log` is append-only.
- A sale is never edited: it is cancelled and rung up again.
- Never ship the Supabase `service_role` key in the app; terminals use per-terminal auth + RLS.

## Engineering standards
- TypeScript `strict`, `noUncheckedIndexedAccess`. ESLint (errors, not warnings), Prettier, LF line endings.
- **No God Files (enforced by ESLint `max-lines`):** Every source file must have a single clear responsibility and stay under **240 lines** (excluding blank lines and comments). Views are split into feature folders (`src/renderer/features/<module>/`) + reusable UI primitives (`src/renderer/components/ui/`), and SQLite persistence is split by domain area (`src/infrastructure/db/repos/`).
- **Visual & Color Standard (sea green with blue, see ADR-17):** tokens live in `src/renderer/styles.css` (`@theme`).
  - **Surfaces:** cool white canvas `hielo #EDF4F6`, `surface #FFFFFF` panels, `sunk #E0EAEE` wells, dark green menu `fondo #06393D`. Borders over shadows.
  - **Ink:** navy ink `#0B2B3D` for text; `ink-muted #436070` for secondary text.
  - **Pino `#005859` (dark sea green):** the one primary action per screen, active navigation, prices. **Azul `#1B5F8C`:** wholesale.
  - **Limón `#14764F`:** money coming in (Cobrar, change, abonos). **Mango `#8F5300`:** debt and practice mode. **Chile `#B3261E`:** danger and errors.
  - **Type:** Atkinson Hyperlegible Next (UI) and Big Shoulders Display (prices, totals, weights), bundled locally via `@fontsource-variable` so they work offline and under the CSP.
  - No dark or neon surfaces besides the menu; no all-caps labels. Animations only answer an action, under 250 ms, opacity and transform only.
- Layers (enforced by ESLint `no-restricted-imports`):
  - `domain/` pure: pricing, FIFO, fiado. No IO, no Electron, no SQLite, no `Date.now()`.
  - `application/` use cases, talk to ports only.
  - `infrastructure/` SQLite repos, Supabase sync, hardware.
  - `renderer/` React; never imports `infrastructure/`, only the typed preload API.
- Electron: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, zod-validated IPC, strict CSP.
- Tests (Vitest): domain unit tests with hand-written expected values; use-case tests on real in-memory SQLite with migrations applied; property tests (`fast-check`) for money/stock; Playwright E2E later for the 5 critical flows. Injected `Clock` and `IdGen`. Every fixed bug gets a test first.
- CI (GitHub Actions, later): `tsc --noEmit`, `eslint --max-warnings=0`, `vitest`, on Windows.
- Migrations: numbered, forward-only, transactional, DB backup taken before applying.
- Backups: SQLite online backup API, rotating copies + off-machine copy; test a restore at least once.
- Logging: structured, redacted of secrets, correlation id per sale. Failed print/scan/sync leaves a trace.

## Invariants (each must get a test)
| ID | Invariant |
|----|-----------|
| INV-01 | Stock never goes negative (sale refused or explicitly flagged) |
| INV-02 | `sales.total` = Σ sale line totals |
| INV-03 | Σ payments (incl. fiado charge) for a sale = `sales.total` |
| INV-04 | Voiding restores the exact batches consumed, once; voiding twice is a no-op |
| INV-05 | Closed/voided sale never edited in place |
| INV-06 | `customers.fiado_balance` = Σ fiado ledger rows (cache only) |
| INV-07 | Every refused owner action writes an audit row |
| INV-08 | No owner action succeeds without the owner inside or a valid passcode |
| INV-09 | FIFO consumes oldest batch first; a sale spanning batches records all |
| INV-10 | `0 <= remaining_qty <= initial_qty` |
| INV-11 | No floats for money or quantities |
| INV-12 | A synced outbox row applied twice leaves cloud state identical |
| INV-13 | Printer/scanner failure never blocks or loses a sale |
| INV-14 | No secret in logs, audit log or renderer bundle |

## Deferred (debt register)
Formal CI gates/coverage ratchet, Stryker, Sentry, signed installers, full docs set. Add when there is a real deployment. (An unsigned installer exists: `npm run installer`.)

## SQLite schema (draft v2)
This is the first draft. The schema in force is `src/infrastructure/db/migrations.ts` and `migration-002.ts` (fridges, stock log, cash movements); `max_days_in_stock` and expiry dates are no longer used.

All money columns `*_cents INTEGER`, quantities `*_milli INTEGER`.

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT);

CREATE TABLE terminals (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE workers (id TEXT PRIMARY KEY, name TEXT NOT NULL, active INTEGER DEFAULT 1, updated_at TEXT);
CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, updated_at TEXT);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  barcode TEXT UNIQUE,
  category_id TEXT REFERENCES categories(id),
  base_unit TEXT NOT NULL CHECK (base_unit IN ('kg','piece')),
  retail_price_cents INTEGER NOT NULL CHECK (retail_price_cents >= 0),     -- per 1 kg or 1 piece
  wholesale_price_cents INTEGER NOT NULL CHECK (wholesale_price_cents >= 0),
  min_stock_milli INTEGER DEFAULT 0,
  max_days_in_stock INTEGER,
  fast_key INTEGER DEFAULT 0,
  active INTEGER DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE presentations (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  qty_milli INTEGER,                    -- NULL = variable weight each time
  barcode TEXT UNIQUE,
  updated_at TEXT NOT NULL
);

CREATE TABLE suppliers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT, updated_at TEXT);

CREATE TABLE purchases (
  id TEXT PRIMARY KEY,
  supplier_id TEXT REFERENCES suppliers(id),
  purchased_at TEXT NOT NULL,
  total_cost_cents INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE batches (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  purchase_id TEXT REFERENCES purchases(id),
  presentation_id TEXT REFERENCES presentations(id),
  received_at TEXT NOT NULL,
  expires_at TEXT,
  initial_qty_milli INTEGER NOT NULL CHECK (initial_qty_milli > 0),
  remaining_qty_milli INTEGER NOT NULL,
  cost_total_cents INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (remaining_qty_milli >= 0 AND remaining_qty_milli <= initial_qty_milli)
);
CREATE INDEX idx_batches_fifo ON batches(product_id, received_at) WHERE remaining_qty_milli > 0;

CREATE TABLE inventory_adjustments (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  batch_id TEXT REFERENCES batches(id),
  qty_delta_milli INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('home_use','shrinkage','count_fix','other')),
  note TEXT,
  worker_id TEXT REFERENCES workers(id),
  terminal_id TEXT REFERENCES terminals(id),
  pin_used INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL, phone TEXT,
  always_wholesale INTEGER DEFAULT 0,
  fiado_balance_cents INTEGER DEFAULT 0,    -- cache of fiado_ledger sum (INV-06)
  updated_at TEXT NOT NULL
);

CREATE TABLE fiado_ledger (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  sale_id TEXT REFERENCES sales(id),
  kind TEXT NOT NULL CHECK (kind IN ('charge','payment','adjustment')),
  amount_cents INTEGER NOT NULL,            -- charge > 0 increases debt, payment < 0 decreases
  method TEXT CHECK (method IN ('cash','transfer','card')),
  created_at TEXT NOT NULL
);

CREATE TABLE carts (
  id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES workers(id),
  customer_id TEXT REFERENCES customers(id),
  price_list TEXT NOT NULL DEFAULT 'retail' CHECK (price_list IN ('retail','wholesale')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE cart_items (
  id TEXT PRIMARY KEY,
  cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  presentation_id TEXT REFERENCES presentations(id),
  qty_milli INTEGER NOT NULL CHECK (qty_milli > 0),
  unit_price_override_cents INTEGER
);

CREATE TABLE sales (
  id TEXT PRIMARY KEY,
  terminal_id TEXT NOT NULL REFERENCES terminals(id),
  folio INTEGER NOT NULL,                   -- per-terminal sequence
  worker_id TEXT NOT NULL REFERENCES workers(id),
  customer_id TEXT REFERENCES customers(id),
  price_list TEXT NOT NULL,
  total_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','voided')),
  voided_reason TEXT,
  voided_at TEXT,
  replaces_sale_id TEXT REFERENCES sales(id),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE (terminal_id, folio)
);
CREATE INDEX idx_sales_created ON sales(created_at);

CREATE TABLE sale_items (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  presentation_id TEXT REFERENCES presentations(id),
  qty_milli INTEGER NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  line_total_cents INTEGER NOT NULL
);
CREATE INDEX idx_sale_items_sale ON sale_items(sale_id);

-- FIFO may span batches: one row per batch consumed (needed for exact void, INV-04)
CREATE TABLE sale_item_batches (
  id TEXT PRIMARY KEY,
  sale_item_id TEXT NOT NULL REFERENCES sale_items(id),
  batch_id TEXT NOT NULL REFERENCES batches(id),
  qty_milli INTEGER NOT NULL,
  unit_cost_cents_per_kg INTEGER NOT NULL    -- snapshot for profit
);

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  method TEXT NOT NULL CHECK (method IN ('cash','transfer','card','fiado')),  -- 'fiado' = portion put on tab; mirrored by a fiado_ledger 'charge'
  amount_cents INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_payments_sale ON payments(sale_id);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT REFERENCES customers(id),
  due_at TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  note TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  qty_milli INTEGER NOT NULL
);

CREATE TABLE cash_cuts (
  id TEXT PRIMARY KEY,
  terminal_id TEXT REFERENCES terminals(id),
  worker_id TEXT REFERENCES workers(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  opened_at TEXT, closed_at TEXT,
  opening_cash_cents INTEGER,
  counted_cash_cents INTEGER,
  expected_cash_cents INTEGER,
  expected_transfer_cents INTEGER,
  updated_at TEXT NOT NULL
);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  entity TEXT, entity_id TEXT,
  worker_id TEXT, terminal_id TEXT,
  pin_used INTEGER DEFAULT 0,
  detail_json TEXT,                          -- {before, after, reason}
  created_at TEXT NOT NULL
);

CREATE TABLE sync_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  op TEXT NOT NULL,
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','synced','dead')),
  retry_count INTEGER DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  synced_at TEXT
);
```

Notes: FIFO sale consumes oldest batches first. Add `business_id` to every table when multi-business is introduced.
