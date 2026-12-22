import type {
  BulkPriceUpdateInput,
  CategoryDto,
  PresentationDto,
  ProductDto,
  UpsertProductInput,
  WorkerDto,
} from '../../../application/types';
import { daysInStock, isAging } from '../../../domain/aging';
import type { BaseUnit } from '../../../domain/format';
import { assertInt, divRoundHalfUp, MILLI_PER_UNIT } from '../../../domain/money';
import { type DbContext, enqueueOutbox, recordAudit } from './outbox-audit-helper';

interface RawProductRow {
  id: string;
  name: string;
  barcode: string | null;
  category_id: string | null;
  category_name: string | null;
  base_unit: BaseUnit;
  retail_price_cents: number;
  wholesale_price_cents: number;
  min_stock_milli: number;
  max_days_in_stock: number | null;
  fast_key: number;
  active: number;
}

export function listWorkers(ctx: DbContext): WorkerDto[] {
  const rows = ctx.db
    .prepare('SELECT id, name, active FROM workers WHERE active = 1 ORDER BY rowid ASC')
    .all() as { id: string; name: string; active: number }[];
  return rows.map((r) => ({ id: r.id, name: r.name, active: r.active === 1 }));
}

export function createWorker(ctx: DbContext, name: string): WorkerDto {
  const id = ctx.idGen.nextId();
  const nowIso = new Date().toISOString();
  const run = ctx.db.transaction(() => {
    ctx.db
      .prepare('INSERT INTO workers (id, name, active, updated_at) VALUES (?, ?, 1, ?)')
      .run(id, name.trim(), nowIso);
    const cartId = ctx.idGen.nextId();
    ctx.db
      .prepare(
        `INSERT INTO carts (id, worker_id, customer_id, price_list, created_at, updated_at)
         VALUES (?, ?, NULL, 'retail', ?, ?)`,
      )
      .run(cartId, id, nowIso, nowIso);
  });
  run();
  return { id, name: name.trim(), active: true };
}

export function listCategories(ctx: DbContext): CategoryDto[] {
  return ctx.db
    .prepare('SELECT id, name FROM categories ORDER BY name ASC')
    .all() as CategoryDto[];
}

export function createCategory(ctx: DbContext, name: string): CategoryDto {
  const id = ctx.idGen.nextId();
  const nowIso = new Date().toISOString();
  ctx.db
    .prepare('INSERT INTO categories (id, name, updated_at) VALUES (?, ?, ?)')
    .run(id, name.trim(), nowIso);
  return { id, name: name.trim() };
}

export function listProducts(ctx: DbContext, nowMs: number): ProductDto[] {
  const rows = ctx.db
    .prepare(
      `SELECT p.id, p.name, p.barcode, p.category_id, c.name AS category_name,
              p.base_unit, p.retail_price_cents, p.wholesale_price_cents,
              p.min_stock_milli, p.max_days_in_stock, p.fast_key, p.active
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.active = 1
       ORDER BY p.fast_key DESC, p.name ASC`,
    )
    .all() as RawProductRow[];

  const presentations = ctx.db
    .prepare('SELECT id, product_id, name, qty_milli, barcode FROM presentations ORDER BY name ASC')
    .all() as {
    id: string;
    product_id: string;
    name: string;
    qty_milli: number | null;
    barcode: string | null;
  }[];

  const batches = ctx.db
    .prepare(
      `SELECT id, product_id, received_at, expires_at, initial_qty_milli, remaining_qty_milli, cost_total_cents
       FROM batches
       ORDER BY received_at ASC`,
    )
    .all() as {
    id: string;
    product_id: string;
    received_at: string;
    expires_at: string | null;
    initial_qty_milli: number;
    remaining_qty_milli: number;
    cost_total_cents: number;
  }[];

  return rows.map((p) => {
    const prodPres: PresentationDto[] = presentations
      .filter((pr) => pr.product_id === p.id)
      .map((pr) => ({
        id: pr.id,
        productId: pr.product_id,
        name: pr.name,
        qtyMilli: pr.qty_milli,
        barcode: pr.barcode,
      }));

    const allProdBatches = batches.filter((b) => b.product_id === p.id);
    const activeBatches = allProdBatches.filter((b) => b.remaining_qty_milli > 0);
    const stockMilli = activeBatches.reduce((sum, b) => sum + b.remaining_qty_milli, 0);
    const oldest = activeBatches[0];
    const oldestBatchReceivedAt = oldest ? oldest.received_at : null;
    const days = oldestBatchReceivedAt !== null ? daysInStock(oldestBatchReceivedAt, nowMs) : null;
    const agingAlert =
      oldestBatchReceivedAt !== null
        ? isAging(oldestBatchReceivedAt, p.max_days_in_stock, nowMs)
        : false;

    const expiries = activeBatches
      .map((b) => b.expires_at)
      .filter((e): e is string => e !== null)
      .sort();
    const nearestExpiryAt = expiries[0] ?? null;

    const latestBatch = allProdBatches[allProdBatches.length - 1];
    const latestCostPerUnitCents = latestBatch
      ? divRoundHalfUp(latestBatch.cost_total_cents * MILLI_PER_UNIT, latestBatch.initial_qty_milli)
      : null;

    return {
      id: p.id,
      name: p.name,
      barcode: p.barcode,
      categoryId: p.category_id,
      categoryName: p.category_name,
      baseUnit: p.base_unit,
      retailPriceCents: p.retail_price_cents,
      wholesalePriceCents: p.wholesale_price_cents,
      minStockMilli: p.min_stock_milli,
      maxDaysInStock: p.max_days_in_stock,
      fastKey: p.fast_key === 1,
      active: p.active === 1,
      stockMilli,
      oldestBatchReceivedAt,
      daysInFridge: days,
      isAgingAlert: agingAlert,
      isLowStockAlert: stockMilli <= p.min_stock_milli,
      nearestExpiryAt,
      latestCostPerUnitCents,
      presentations: prodPres,
    };
  });
}

export function upsertProduct(
  ctx: DbContext,
  input: UpsertProductInput,
  nowIso: string,
  nowMs: number,
): ProductDto {
  assertInt(input.retailPriceCents, 'retailPriceCents');
  assertInt(input.wholesalePriceCents, 'wholesalePriceCents');
  assertInt(input.minStockMilli, 'minStockMilli');

  const productId = input.id ?? ctx.idGen.nextId();
  const run = ctx.db.transaction(() => {
    ctx.db
      .prepare(
        `INSERT INTO products (
           id, name, barcode, category_id, base_unit,
           retail_price_cents, wholesale_price_cents, min_stock_milli,
           max_days_in_stock, fast_key, active, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           barcode = excluded.barcode,
           category_id = excluded.category_id,
           base_unit = excluded.base_unit,
           retail_price_cents = excluded.retail_price_cents,
           wholesale_price_cents = excluded.wholesale_price_cents,
           min_stock_milli = excluded.min_stock_milli,
           max_days_in_stock = excluded.max_days_in_stock,
           fast_key = excluded.fast_key,
           updated_at = excluded.updated_at`,
      )
      .run(
        productId,
        input.name.trim(),
        input.barcode ?? null,
        input.categoryId ?? null,
        input.baseUnit,
        input.retailPriceCents,
        input.wholesalePriceCents,
        input.minStockMilli,
        input.maxDaysInStock ?? null,
        input.fastKey ? 1 : 0,
        nowIso,
      );

    if (input.presentations) {
      ctx.db.prepare('DELETE FROM presentations WHERE product_id = ?').run(productId);
      for (const pr of input.presentations) {
        ctx.db
          .prepare(
            `INSERT INTO presentations (id, product_id, name, qty_milli, barcode, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .run(
            pr.id ?? ctx.idGen.nextId(),
            productId,
            pr.name.trim(),
            pr.qtyMilli,
            pr.barcode ?? null,
            nowIso,
          );
      }
    }

    enqueueOutbox(ctx, 'products', productId, 'UPSERT', { id: productId, ...input }, nowIso);
  });
  run();

  const found = listProducts(ctx, nowMs).find((p) => p.id === productId);
  if (!found) throw new Error('Failed to load upserted product');
  return found;
}

export function bulkUpdatePrices(
  ctx: DbContext,
  updates: BulkPriceUpdateInput['updates'],
  workerId: string,
  nowIso: string,
): void {
  const run = ctx.db.transaction(() => {
    const beforeAfter: Record<string, unknown>[] = [];
    for (const u of updates) {
      assertInt(u.retailPriceCents, 'retailPriceCents');
      assertInt(u.wholesalePriceCents, 'wholesalePriceCents');
      const prev = ctx.db
        .prepare('SELECT retail_price_cents, wholesale_price_cents FROM products WHERE id = ?')
        .get(u.productId) as
        | { retail_price_cents: number; wholesale_price_cents: number }
        | undefined;
      if (!prev) continue;

      ctx.db
        .prepare(
          `UPDATE products
           SET retail_price_cents = ?, wholesale_price_cents = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(u.retailPriceCents, u.wholesalePriceCents, nowIso, u.productId);

      beforeAfter.push({
        productId: u.productId,
        before: prev,
        after: {
          retail_price_cents: u.retailPriceCents,
          wholesale_price_cents: u.wholesalePriceCents,
        },
      });
    }

    recordAudit(ctx, {
      action: 'bulk_price_update',
      entity: 'products',
      entityId: null,
      workerId,
      pinUsed: true,
      detail: { updates: beforeAfter },
      nowIso,
    });
  });
  run();
}

