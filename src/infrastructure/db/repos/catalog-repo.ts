import type {
  CategoryDto,
  PresentationDto,
  ProductDto,
  UpsertProductInput,
  WorkerDto,
} from '../../../application/types';
import type { BaseUnit } from '../../../domain/format';
import { assertInt, divRoundHalfUp, MILLI_PER_UNIT } from '../../../domain/money';
import { setStock } from './inventory-repo';
import type { DbContext } from './outbox-audit-helper';
import { savePresentations } from './presentations-repo';
import { saveProductPhoto } from './product-photos-repo';

interface RawProductRow {
  id: string;
  name: string;
  barcode: string | null;
  category_id: string | null;
  category_name: string | null;
  base_unit: BaseUnit;
  retail_price_cents: number;
  wholesale_price_cents: number;
  icon: string | null;
  photo_at: string | null;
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
    .prepare('SELECT id, name FROM categories ORDER BY sort_order ASC, name ASC')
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

function groupByProduct<T extends { product_id: string }>(rows: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.product_id);
    if (group) group.push(row);
    else groups.set(row.product_id, [row]);
  }
  return groups;
}

export function listProducts(ctx: DbContext): ProductDto[] {
  const rows = ctx.db
    .prepare(
      `SELECT p.id, p.name, p.barcode, p.category_id, c.name AS category_name,
              p.base_unit, p.retail_price_cents, p.wholesale_price_cents,
              p.fast_key, p.active,
              p.icon, ph.updated_at AS photo_at
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_photos ph ON ph.product_id = p.id
       WHERE p.active = 1
       ORDER BY p.fast_key DESC, p.name ASC`,
    )
    .all() as RawProductRow[];

  const presentations = ctx.db
    .prepare('SELECT id, product_id, name, qty_milli, barcode FROM presentations WHERE active = 1 ORDER BY name ASC')
    .all() as {
    id: string;
    product_id: string;
    name: string;
    qty_milli: number | null;
    barcode: string | null;
  }[];

  const batches = ctx.db
    .prepare(
      `SELECT id, product_id, received_at, initial_qty_milli, remaining_qty_milli, cost_total_cents
       FROM batches
       ORDER BY received_at ASC`,
    )
    .all() as {
    id: string;
    product_id: string;
    received_at: string;
    initial_qty_milli: number;
    remaining_qty_milli: number;
    cost_total_cents: number;
  }[];

  const presentationsOf = groupByProduct(presentations);
  const batchesOf = groupByProduct(batches);

  return rows.map((p) => {
    const prodPres: PresentationDto[] = (presentationsOf.get(p.id) ?? []).map((pr) => ({
      id: pr.id,
      productId: pr.product_id,
      name: pr.name,
      qtyMilli: pr.qty_milli,
      barcode: pr.barcode,
    }));

    const allProdBatches = batchesOf.get(p.id) ?? [];
    const activeBatches = allProdBatches.filter((b) => b.remaining_qty_milli > 0);
    const stockMilli = activeBatches.reduce((sum, b) => sum + b.remaining_qty_milli, 0);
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
      fastKey: p.fast_key === 1,
      active: p.active === 1,
      icon: p.icon,
      photoAt: p.photo_at,
      stockMilli,
      lastEntryAt: latestBatch ? latestBatch.received_at : null,
      latestCostPerUnitCents,
      presentations: prodPres,
    };
  });
}

export function upsertProduct(
  ctx: DbContext,
  input: UpsertProductInput,
  nowIso: string,
): ProductDto {
  assertInt(input.retailPriceCents, 'retailPriceCents');
  assertInt(input.wholesalePriceCents, 'wholesalePriceCents');

  const productId = input.id ?? ctx.idGen.nextId();
  const run = ctx.db.transaction(() => {
    ctx.db
      .prepare(
        `INSERT INTO products (
           id, name, barcode, category_id, base_unit,
           retail_price_cents, wholesale_price_cents,
           fast_key, active, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           barcode = excluded.barcode,
           category_id = excluded.category_id,
           base_unit = excluded.base_unit,
           retail_price_cents = excluded.retail_price_cents,
           wholesale_price_cents = excluded.wholesale_price_cents,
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
        input.fastKey ? 1 : 0,
        nowIso,
      );

    // Leaving the picture out must not erase it.
    if (input.icon !== undefined) {
      ctx.db.prepare('UPDATE products SET icon = ? WHERE id = ?').run(input.icon, productId);
    }
    if (input.photo !== undefined) saveProductPhoto(ctx, productId, input.photo, nowIso);
    if (input.presentations) savePresentations(ctx, productId, input.presentations, nowIso);
    if (input.countedMilli !== undefined) {
      if (!input.workerId) throw new Error('Someone must answer for the count');
      setStock(ctx, productId, input.countedMilli, input.workerId, nowIso);
    }
  });
  run();

  const found = listProducts(ctx).find((p) => p.id === productId);
  if (!found) throw new Error('Failed to load upserted product');
  return found;
}
