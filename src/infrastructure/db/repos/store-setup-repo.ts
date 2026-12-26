import type { DemoDataStatusDto } from '../../../application/store-types';
import { SAMPLE_CATEGORIES, SAMPLE_PRODUCTS } from '../sample-names';
import type { DbContext } from './outbox-audit-helper';

function getSetting(ctx: DbContext, key: string): string | null {
  const row = ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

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
 * counted again, because practice sales took from them. Workers and settings stay too.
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
