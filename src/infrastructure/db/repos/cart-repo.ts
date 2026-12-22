import type { RemovedCartLine } from '../../../application/ports';
import type { CartDto, CartItemDto } from '../../../application/types';
import type { BaseUnit } from '../../../domain/format';
import { assertInt, lineTotal, type Cents, type Milli } from '../../../domain/money';
import { unitPrice, type PriceList } from '../../../domain/pricing';
import { type DbContext, recordAudit } from './outbox-audit-helper';

export function getCartDto(ctx: DbContext, cartId: string): CartDto {
  const cartRow = ctx.db
    .prepare(
      `SELECT c.id, c.worker_id, w.name AS worker_name,
              c.customer_id, cu.name AS customer_name, cu.always_wholesale,
              c.price_list
       FROM carts c
       JOIN workers w ON w.id = c.worker_id
       LEFT JOIN customers cu ON cu.id = c.customer_id
       WHERE c.id = ?`,
    )
    .get(cartId) as
    | {
        id: string;
        worker_id: string;
        worker_name: string;
        customer_id: string | null;
        customer_name: string | null;
        always_wholesale: number | null;
        price_list: PriceList;
      }
    | undefined;

  if (!cartRow) {
    throw new Error(`Cart ${cartId} not found`);
  }

  const itemRows = ctx.db
    .prepare(
      `SELECT ci.id, ci.cart_id, ci.product_id, p.name AS product_name, p.base_unit,
              ci.presentation_id, pr.name AS presentation_name,
              ci.qty_milli, p.retail_price_cents, p.wholesale_price_cents,
              ci.unit_price_override_cents,
              COALESCE((SELECT SUM(b.remaining_qty_milli) FROM batches b WHERE b.product_id = p.id AND b.remaining_qty_milli > 0), 0) AS available_stock_milli
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       LEFT JOIN presentations pr ON pr.id = ci.presentation_id
       WHERE ci.cart_id = ?
       ORDER BY ci.rowid ASC`,
    )
    .all(cartId) as {
    id: string;
    cart_id: string;
    product_id: string;
    product_name: string;
    base_unit: BaseUnit;
    presentation_id: string | null;
    presentation_name: string | null;
    qty_milli: number;
    retail_price_cents: number;
    wholesale_price_cents: number;
    unit_price_override_cents: number | null;
    available_stock_milli: number;
  }[];

  const items: CartItemDto[] = itemRows.map((row) => {
    const effectiveUnitPriceCents = unitPrice(
      {
        qtyMilli: row.qty_milli,
        prices: {
          retailPriceCents: row.retail_price_cents,
          wholesalePriceCents: row.wholesale_price_cents,
        },
        ...(row.unit_price_override_cents !== null
          ? { unitPriceOverrideCents: row.unit_price_override_cents }
          : {}),
      },
      cartRow.price_list,
    );
    const lineTotalCents = lineTotal(row.qty_milli, effectiveUnitPriceCents);

    return {
      id: row.id,
      cartId: row.cart_id,
      productId: row.product_id,
      productName: row.product_name,
      baseUnit: row.base_unit,
      presentationId: row.presentation_id,
      presentationName: row.presentation_name,
      qtyMilli: row.qty_milli,
      retailPriceCents: row.retail_price_cents,
      wholesalePriceCents: row.wholesale_price_cents,
      unitPriceOverrideCents: row.unit_price_override_cents,
      effectiveUnitPriceCents,
      lineTotalCents,
      availableStockMilli: row.available_stock_milli,
    };
  });

  const totalCents = items.reduce((sum, i) => sum + i.lineTotalCents, 0);

  return {
    id: cartRow.id,
    workerId: cartRow.worker_id,
    workerName: cartRow.worker_name,
    customerId: cartRow.customer_id,
    customerName: cartRow.customer_name,
    customerAlwaysWholesale: cartRow.always_wholesale === 1,
    priceList: cartRow.price_list,
    items,
    totalCents,
  };
}

export function listCarts(ctx: DbContext): CartDto[] {
  const ids = ctx.db
    .prepare(
      `SELECT c.id
       FROM carts c
       JOIN workers w ON w.id = c.worker_id
       WHERE w.active = 1
       ORDER BY w.rowid ASC`,
    )
    .all() as { id: string }[];
  return ids.map((r) => getCartDto(ctx, r.id));
}

export function setCartPriceList(
  ctx: DbContext,
  cartId: string,
  priceList: PriceList,
  nowIso: string,
): CartDto {
  ctx.db
    .prepare('UPDATE carts SET price_list = ?, updated_at = ? WHERE id = ?')
    .run(priceList, nowIso, cartId);
  return getCartDto(ctx, cartId);
}

export function setCartCustomer(
  ctx: DbContext,
  cartId: string,
  customerId: string | null,
  nowIso: string,
): CartDto {
  const run = ctx.db.transaction(() => {
    if (customerId) {
      const cust = ctx.db
        .prepare('SELECT always_wholesale FROM customers WHERE id = ?')
        .get(customerId) as { always_wholesale: number } | undefined;
      if (cust && cust.always_wholesale === 1) {
        ctx.db
          .prepare('UPDATE carts SET customer_id = ?, price_list = ?, updated_at = ? WHERE id = ?')
          .run(customerId, 'wholesale', nowIso, cartId);
        return;
      }
    }
    // Wholesale came with the previous customer, so it leaves with them.
    const before = getCartDto(ctx, cartId);
    const priceList = before.customerAlwaysWholesale ? 'retail' : before.priceList;
    ctx.db
      .prepare('UPDATE carts SET customer_id = ?, price_list = ?, updated_at = ? WHERE id = ?')
      .run(customerId, priceList, nowIso, cartId);
  });
  run();
  return getCartDto(ctx, cartId);
}

export function upsertCartItem(
  ctx: DbContext,
  cartId: string,
  productId: string,
  presentationId: string | null,
  qtyMilli: Milli,
  nowIso: string,
): CartDto {
  assertInt(qtyMilli, 'qtyMilli');
  if (qtyMilli <= 0) throw new RangeError('qtyMilli must be > 0');

  const existing = ctx.db
    .prepare(
      `SELECT id FROM cart_items
       WHERE cart_id = ? AND product_id = ? AND COALESCE(presentation_id, '') = COALESCE(?, '')`,
    )
    .get(cartId, productId, presentationId) as { id: string } | undefined;

  if (existing) {
    ctx.db.prepare('UPDATE cart_items SET qty_milli = ? WHERE id = ?').run(qtyMilli, existing.id);
  } else {
    ctx.db
      .prepare(
        `INSERT INTO cart_items (id, cart_id, product_id, presentation_id, qty_milli, unit_price_override_cents)
         VALUES (?, ?, ?, ?, ?, NULL)`,
      )
      .run(ctx.idGen.nextId(), cartId, productId, presentationId, qtyMilli);
  }
  ctx.db.prepare('UPDATE carts SET updated_at = ? WHERE id = ?').run(nowIso, cartId);
  return getCartDto(ctx, cartId);
}

export function setCartItemPriceOverride(
  ctx: DbContext,
  cartItemId: string,
  unitPriceOverrideCents: Cents | null,
  workerId: string,
  nowIso: string,
): CartDto {
  if (unitPriceOverrideCents !== null) {
    assertInt(unitPriceOverrideCents, 'unitPriceOverrideCents');
    if (unitPriceOverrideCents < 0) {
      throw new RangeError('unitPriceOverrideCents must be >= 0');
    }
  }

  const row = ctx.db
    .prepare('SELECT cart_id, product_id, unit_price_override_cents FROM cart_items WHERE id = ?')
    .get(cartItemId) as
    | { cart_id: string; product_id: string; unit_price_override_cents: number | null }
    | undefined;
  if (!row) throw new Error(`Cart item ${cartItemId} not found`);

  ctx.db
    .prepare('UPDATE cart_items SET unit_price_override_cents = ? WHERE id = ?')
    .run(unitPriceOverrideCents, cartItemId);

  recordAudit(ctx, {
    action: 'cart_line_price_override',
    entity: 'cart_item',
    entityId: cartItemId,
    workerId,
    pinUsed: true,
    detail: {
      productId: row.product_id,
      before: row.unit_price_override_cents,
      after: unitPriceOverrideCents,
    },
    nowIso,
  });

  return getCartDto(ctx, row.cart_id);
}

export function removeCartItem(ctx: DbContext, cartItemId: string, nowIso: string): CartDto {
  const row = ctx.db
    .prepare('SELECT cart_id FROM cart_items WHERE id = ?')
    .get(cartItemId) as { cart_id: string } | undefined;
  if (!row) throw new Error(`Cart item ${cartItemId} not found`);
  ctx.db.prepare('DELETE FROM cart_items WHERE id = ?').run(cartItemId);
  ctx.db.prepare('UPDATE carts SET updated_at = ? WHERE id = ?').run(nowIso, row.cart_id);
  return getCartDto(ctx, row.cart_id);
}

/** The line exactly as stored, to be able to put it back. */
export function getCartLine(ctx: DbContext, cartItemId: string): RemovedCartLine | null {
  const row = ctx.db
    .prepare(
      `SELECT id, cart_id AS cartId, product_id AS productId, presentation_id AS presentationId,
              qty_milli AS qtyMilli, unit_price_override_cents AS unitPriceOverrideCents
       FROM cart_items WHERE id = ?`,
    )
    .get(cartItemId) as RemovedCartLine | undefined;
  return row ?? null;
}

/** Puts a removed line back with its price. If the product was added again meanwhile, it adds up. */
export function restoreCartLine(ctx: DbContext, line: RemovedCartLine, nowIso: string): CartDto {
  const same = getCartDto(ctx, line.cartId).items.find(
    (i) => i.productId === line.productId && i.presentationId === line.presentationId,
  );
  if (same) {
    const qtyMilli = same.qtyMilli + line.qtyMilli;
    return upsertCartItem(ctx, line.cartId, line.productId, line.presentationId, qtyMilli, nowIso);
  }
  ctx.db
    .prepare(
      `INSERT INTO cart_items (id, cart_id, product_id, presentation_id, qty_milli, unit_price_override_cents)
       VALUES (@id, @cartId, @productId, @presentationId, @qtyMilli, @unitPriceOverrideCents)`,
    )
    .run(line);
  return getCartDto(ctx, line.cartId);
}

export function clearCart(ctx: DbContext, cartId: string, nowIso: string): CartDto {
  ctx.db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cartId);
  ctx.db
    .prepare('UPDATE carts SET customer_id = NULL, price_list = ?, updated_at = ? WHERE id = ?')
    .run('retail', nowIso, cartId);
  return getCartDto(ctx, cartId);
}

