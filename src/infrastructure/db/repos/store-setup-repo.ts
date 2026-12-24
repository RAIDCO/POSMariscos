import type {
  BusinessProfileDto,
  DemoDataStatusDto,
  FridgeDto,
  StockMovementDto,
  StockMovementKind,
} from '../../../application/store-types';
import type { BaseUnit } from '../../../domain/format';
import { SAMPLE_CATEGORIES, SAMPLE_PRODUCTS } from '../sample-names';
import type { DbContext } from './outbox-audit-helper';

const DEFAULT_PROFILE: BusinessProfileDto = {
  name: 'Mariscos',
  phone: '',
  address: 'Aguascalientes',
  footer: '¡Gracias por su compra!',
};

function getSetting(ctx: DbContext, key: string): string | null {
  const row = ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

function setSetting(ctx: DbContext, key: string, value: string, nowIso: string): void {
  ctx.db
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(key, value, nowIso);
}

// --- Fridges ---------------------------------------------------------------------------------

export function listFridges(ctx: DbContext): FridgeDto[] {
  return ctx.db
    .prepare('SELECT id, name FROM fridges WHERE active = 1 ORDER BY sort_order ASC, rowid ASC')
    .all() as FridgeDto[];
}

export function saveFridge(
  ctx: DbContext,
  input: { id?: string | undefined; name: string },
  nowIso: string,
): FridgeDto {
  const id = input.id ?? ctx.idGen.nextId();
  const name = input.name.trim();
  if (listFridges(ctx).some((f) => f.id !== id && f.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('Fridge name already exists');
  }
  ctx.db
    .prepare(
      `INSERT INTO fridges (id, name, sort_order, active, updated_at)
       VALUES (?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM fridges), 1, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`,
    )
    .run(id, name, nowIso);
  return { id, name };
}

/** The fridge leaves the list; its products stay in the catalog without an assigned fridge. */
export function archiveFridge(ctx: DbContext, fridgeId: string, nowIso: string): void {
  ctx.db.transaction(() => {
    ctx.db
      .prepare('UPDATE products SET fridge_id = NULL, updated_at = ? WHERE fridge_id = ?')
      .run(nowIso, fridgeId);
    ctx.db.prepare('UPDATE fridges SET active = 0, updated_at = ? WHERE id = ?').run(nowIso, fridgeId);
  })();
}

export function setProductFridge(
  ctx: DbContext,
  productId: string,
  fridgeId: string | null,
  nowIso: string,
): void {
  ctx.db
    .prepare('UPDATE products SET fridge_id = ?, updated_at = ? WHERE id = ?')
    .run(fridgeId, nowIso, productId);
}

// --- Catalog and people ----------------------------------------------------------------------

/** Hides a product from every screen and frees its barcode. Past sales keep its name. */
export function archiveProduct(ctx: DbContext, productId: string, nowIso: string): void {
  ctx.db.transaction(() => {
    ctx.db.prepare('DELETE FROM cart_items WHERE product_id = ?').run(productId);
    ctx.db
      .prepare('UPDATE presentations SET barcode = NULL, updated_at = ? WHERE product_id = ?')
      .run(nowIso, productId);
    ctx.db
      .prepare('UPDATE products SET active = 0, barcode = NULL, updated_at = ? WHERE id = ?')
      .run(nowIso, productId);
  })();
}

export function renameWorker(ctx: DbContext, workerId: string, name: string, nowIso: string): void {
  ctx.db
    .prepare('UPDATE workers SET name = ?, updated_at = ? WHERE id = ?')
    .run(name.trim(), nowIso, workerId);
}

export function archiveWorker(ctx: DbContext, workerId: string, nowIso: string): void {
  const active = ctx.db.prepare('SELECT COUNT(*) AS c FROM workers WHERE active = 1').get() as { c: number };
  if (active.c <= 1) throw new Error('At least one worker must remain');
  const open = ctx.db
    .prepare(
      `SELECT COUNT(*) AS c FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.worker_id = ?`,
    )
    .get(workerId) as { c: number };
  if (open.c > 0) throw new Error('Worker still has products in the open account');
  ctx.db.prepare('UPDATE workers SET active = 0, updated_at = ? WHERE id = ?').run(nowIso, workerId);
}

// --- Business data on the ticket -------------------------------------------------------------

export function getBusinessProfile(ctx: DbContext): BusinessProfileDto {
  const raw = getSetting(ctx, 'business_profile');
  if (!raw) return DEFAULT_PROFILE;
  return { ...DEFAULT_PROFILE, ...(JSON.parse(raw) as Partial<BusinessProfileDto>) };
}

export function saveBusinessProfile(
  ctx: DbContext,
  profile: BusinessProfileDto,
  nowIso: string,
): BusinessProfileDto {
  setSetting(ctx, 'business_profile', JSON.stringify(profile), nowIso);
  return profile;
}

// --- Entries and exits log -------------------------------------------------------------------

interface RawMovementRow {
  id: string;
  kind: StockMovementKind;
  product_id: string;
  product_name: string;
  product_icon: string | null;
  product_photo_at: string | null;
  base_unit: BaseUnit;
  qty_milli: number;
  remaining_milli: number | null;
  at: string;
  worker_name: string | null;
  supplier_name: string | null;
  presentation_name: string | null;
  fridge_name: string | null;
  note: string | null;
}

/**
 * Built from what already happened (batches and adjustments), so it can never disagree with the
 * stock. An adjustment that touched several batches is still one line, because it was one event.
 */
export function listStockMovements(ctx: DbContext, limit: number): StockMovementDto[] {
  const rows = ctx.db
    .prepare(
      `SELECT m.*, p.name AS product_name, p.icon AS product_icon,
              ph.updated_at AS product_photo_at, p.base_unit, f.name AS fridge_name
       FROM (
         SELECT b.id, 'purchase' AS kind, b.product_id, b.initial_qty_milli AS qty_milli,
                b.remaining_qty_milli AS remaining_milli, b.received_at AS at,
                NULL AS worker_name, s.name AS supplier_name, pr.name AS presentation_name, NULL AS note
         FROM batches b
         JOIN purchases pu ON pu.id = b.purchase_id
         LEFT JOIN suppliers s ON s.id = pu.supplier_id
         LEFT JOIN presentations pr ON pr.id = b.presentation_id
         UNION ALL
         SELECT MIN(a.id), CASE
                  WHEN a.reason = 'count_fix' AND SUM(a.qty_delta_milli) > 0 THEN 'count_in'
                  WHEN a.reason = 'count_fix' THEN 'count_out'
                  ELSE a.reason END,
                a.product_id, ABS(SUM(a.qty_delta_milli)), NULL, a.created_at,
                w.name, NULL, NULL, a.note
         FROM inventory_adjustments a
         LEFT JOIN workers w ON w.id = a.worker_id
         GROUP BY a.product_id, a.created_at, a.reason, a.worker_id, a.note
       ) m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN fridges f ON f.id = p.fridge_id
       LEFT JOIN product_photos ph ON ph.product_id = p.id
       ORDER BY m.at DESC, m.id DESC
       LIMIT ?`,
    )
    .all(limit) as RawMovementRow[];

  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    productId: r.product_id,
    productName: r.product_name,
    productIcon: r.product_icon,
    productPhotoAt: r.product_photo_at,
    baseUnit: r.base_unit,
    qtyMilli: r.qty_milli,
    remainingMilli: r.remaining_milli,
    at: r.at,
    workerName: r.worker_name,
    supplierName: r.supplier_name,
    presentationName: r.presentation_name,
    fridgeName: r.fridge_name,
    note: r.note,
  }));
}

// --- Sample data -----------------------------------------------------------------------------

export function getDemoDataStatus(ctx: DbContext): DemoDataStatusDto {
  const sales = ctx.db.prepare('SELECT COUNT(*) AS c FROM sales').get() as { c: number };
  return { present: getSetting(ctx, 'demo_data') === '1', salesCount: sales.c };
}

/** Children before parents, so foreign keys hold at every step. */
const STORE_TABLES = [
  'cart_items', 'payments', 'sale_item_batches', 'sale_items', 'fiado_ledger', 'order_items', 'orders',
  'cash_movements', 'cash_cuts', 'inventory_adjustments', 'batches', 'purchases', 'suppliers',
];

/**
 * Leaves the store ready for real use: the sample products, every customer and everything sold
 * while practicing go away. The shop's own products stay with their price and picture, and are
 * counted again, because practice sales took from them. Workers, fridges and settings stay too.
 * Refuses to run once the sample data is gone, so it cannot be used twice by accident.
 */
export function clearDemoData(ctx: DbContext): void {
  if (!getDemoDataStatus(ctx).present) throw new Error('There is no sample data to clear');
  ctx.db.transaction(() => {
    for (const table of STORE_TABLES) ctx.db.prepare(`DELETE FROM ${table}`).run();
    ctx.db.prepare(`UPDATE carts SET customer_id = NULL, price_list = 'retail'`).run();
    ctx.db.prepare('UPDATE sales SET replaces_sale_id = NULL').run();
    for (const table of ['sales', 'customers']) ctx.db.prepare(`DELETE FROM ${table}`).run();
    const removeSample = ctx.db.prepare('DELETE FROM products WHERE barcode = ? OR name = ?');
    for (const sample of SAMPLE_PRODUCTS) removeSample.run(sample.barcode, sample.name);
    const removeEmptyCategory = ctx.db.prepare(
      'DELETE FROM categories WHERE name = ? AND id NOT IN (SELECT category_id FROM products WHERE category_id IS NOT NULL)',
    );
    for (const name of SAMPLE_CATEGORIES) removeEmptyCategory.run(name);
    ctx.db.prepare(`DELETE FROM settings WHERE key = 'demo_data'`).run();
  })();
}
