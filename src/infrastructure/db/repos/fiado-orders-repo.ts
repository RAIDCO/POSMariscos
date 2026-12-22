import type {
  CartDto,
  CustomerDto,
  FiadoLedgerEntryDto,
  OrderDto,
} from '../../../application/types';
import { makePayment } from '../../../domain/fiado';
import type { BaseUnit } from '../../../domain/format';
import { assertInt, type Cents, type Milli } from '../../../domain/money';
import type { PaymentMethod } from '../../../domain/pricing';
import { clearCart, getCartDto, setCartCustomer, upsertCartItem } from './cart-repo';
import { type DbContext, recordAudit } from './outbox-audit-helper';
import { recomputeCustomerFiadoBalance } from './sales-repo';

export function listCustomers(ctx: DbContext): CustomerDto[] {
  const rows = ctx.db
    .prepare(
      `SELECT id, name, phone, always_wholesale, fiado_balance_cents
       FROM customers
       ORDER BY name ASC`,
    )
    .all() as {
    id: string;
    name: string;
    phone: string | null;
    always_wholesale: number;
    fiado_balance_cents: number;
  }[];

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    alwaysWholesale: r.always_wholesale === 1,
    fiadoBalanceCents: r.fiado_balance_cents,
  }));
}

export function upsertCustomer(
  ctx: DbContext,
  input: {
    id?: string | undefined;
    name: string;
    phone?: string | null | undefined;
    alwaysWholesale: boolean;
  },
  nowIso: string,
): CustomerDto {
  const id = input.id ?? ctx.idGen.nextId();
  ctx.db
    .prepare(
      `INSERT INTO customers (id, name, phone, always_wholesale, fiado_balance_cents, updated_at)
       VALUES (?, ?, ?, ?, 0, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         phone = excluded.phone,
         always_wholesale = excluded.always_wholesale,
         updated_at = excluded.updated_at`,
    )
    .run(id, input.name.trim(), input.phone ?? null, input.alwaysWholesale ? 1 : 0, nowIso);

  const found = listCustomers(ctx).find((c) => c.id === id);
  if (!found) throw new Error('Customer not found after upsert');
  return found;
}

export function getCustomerLedger(ctx: DbContext, customerId: string): FiadoLedgerEntryDto[] {
  const rows = ctx.db
    .prepare(
      `SELECT id, customer_id, sale_id, kind, amount_cents, method, created_at
       FROM fiado_ledger
       WHERE customer_id = ?
       ORDER BY rowid DESC`,
    )
    .all(customerId) as {
    id: string;
    customer_id: string;
    sale_id: string | null;
    kind: 'charge' | 'payment' | 'adjustment';
    amount_cents: number;
    method: 'cash' | 'transfer' | 'card' | null;
    created_at: string;
  }[];

  const itemsOf = ctx.db.prepare(
    `SELECT p.name AS productName, si.qty_milli AS qtyMilli, p.base_unit AS baseUnit
     FROM sale_items si JOIN products p ON p.id = si.product_id
     WHERE si.sale_id = ? ORDER BY si.rowid ASC`,
  );
  return rows.map((r) => ({
    id: r.id,
    items: r.sale_id ? (itemsOf.all(r.sale_id) as FiadoLedgerEntryDto['items']) : [],
    customerId: r.customer_id,
    saleId: r.sale_id,
    kind: r.kind,
    amountCents: r.amount_cents,
    method: r.method,
    createdAt: r.created_at,
  }));
}

export function recordFiadoPayment(
  ctx: DbContext,
  customerId: string,
  amountCents: Cents,
  method: Exclude<PaymentMethod, 'fiado'>,
  nowIso: string,
): CustomerDto {
  const run = ctx.db.transaction(() => {
    const currentBalance = recomputeCustomerFiadoBalance(ctx, customerId, nowIso);
    const entry = makePayment(amountCents, currentBalance);
    ctx.db
      .prepare(
        `INSERT INTO fiado_ledger (id, customer_id, sale_id, kind, amount_cents, method, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, ?)`,
      )
      .run(ctx.idGen.nextId(), customerId, entry.kind, entry.amountCents, method, nowIso);
    recomputeCustomerFiadoBalance(ctx, customerId, nowIso);
  });
  run();
  const cust = listCustomers(ctx).find((c) => c.id === customerId);
  if (!cust) throw new Error('Customer not found');
  return cust;
}

export function adjustFiadoBalance(
  ctx: DbContext,
  customerId: string,
  deltaCents: Cents,
  reason: string,
  workerId: string,
  nowIso: string,
): CustomerDto {
  assertInt(deltaCents, 'deltaCents');
  if (deltaCents === 0) throw new RangeError('deltaCents cannot be 0');

  const run = ctx.db.transaction(() => {
    const before = recomputeCustomerFiadoBalance(ctx, customerId, nowIso);
    // Raising the balance is always fine: that is how credit left by a cancelled sale is used up.
    if (deltaCents < 0 && before + deltaCents < 0) {
      throw new RangeError('Fiado balance cannot become negative');
    }
    ctx.db
      .prepare(
        `INSERT INTO fiado_ledger (id, customer_id, sale_id, kind, amount_cents, method, created_at)
         VALUES (?, ?, NULL, 'adjustment', ?, NULL, ?)`,
      )
      .run(ctx.idGen.nextId(), customerId, deltaCents, nowIso);

    const after = recomputeCustomerFiadoBalance(ctx, customerId, nowIso);
    recordAudit(ctx, {
      action: 'adjust_fiado_balance',
      entity: 'customer',
      entityId: customerId,
      workerId,
      pinUsed: true,
      detail: { before, after, deltaCents, reason },
      nowIso,
    });
  });
  run();
  const cust = listCustomers(ctx).find((c) => c.id === customerId);
  if (!cust) throw new Error('Customer not found');
  return cust;
}

export function listOrders(ctx: DbContext): OrderDto[] {
  const rows = ctx.db
    .prepare(
      `SELECT o.id, o.customer_id, cu.name AS customer_name, o.due_at, o.status, o.note
       FROM orders o
       LEFT JOIN customers cu ON cu.id = o.customer_id
       ORDER BY o.due_at ASC`,
    )
    .all() as {
    id: string;
    customer_id: string | null;
    customer_name: string | null;
    due_at: string;
    status: 'pending' | 'completed' | 'cancelled';
    note: string | null;
  }[];

  return rows.map((r) => {
    const items = ctx.db
      .prepare(
        `SELECT oi.id, oi.product_id AS productId, p.name AS productName,
                p.base_unit AS baseUnit, oi.qty_milli AS qtyMilli
         FROM order_items oi
         JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = ?`,
      )
      .all(r.id) as {
      id: string;
      productId: string;
      productName: string;
      baseUnit: BaseUnit;
      qtyMilli: number;
    }[];

    return {
      id: r.id,
      customerId: r.customer_id,
      customerName: r.customer_name,
      dueAt: r.due_at,
      status: r.status,
      note: r.note,
      items,
    };
  });
}

export function createOrder(
  ctx: DbContext,
  input: {
    customerId: string | null;
    dueAt: string;
    note: string | null;
    items: { productId: string; qtyMilli: Milli }[];
  },
  nowIso: string,
): OrderDto {
  if (input.items.length === 0) throw new RangeError('Order must have at least one item');
  const orderId = ctx.idGen.nextId();
  const run = ctx.db.transaction(() => {
    ctx.db
      .prepare(
        `INSERT INTO orders (id, customer_id, due_at, status, note, updated_at)
         VALUES (?, ?, ?, 'pending', ?, ?)`,
      )
      .run(orderId, input.customerId, input.dueAt, input.note, nowIso);

    for (const item of input.items) {
      assertInt(item.qtyMilli, 'qtyMilli');
      ctx.db
        .prepare('INSERT INTO order_items (id, order_id, product_id, qty_milli) VALUES (?, ?, ?, ?)')
        .run(ctx.idGen.nextId(), orderId, item.productId, item.qtyMilli);
    }
  });
  run();
  const found = listOrders(ctx).find((o) => o.id === orderId);
  if (!found) throw new Error('Order not found');
  return found;
}

export function updateOrderStatus(
  ctx: DbContext,
  orderId: string,
  status: 'pending' | 'completed' | 'cancelled',
  nowIso: string,
): OrderDto {
  ctx.db
    .prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
    .run(status, nowIso, orderId);
  const found = listOrders(ctx).find((o) => o.id === orderId);
  if (!found) throw new Error('Order not found');
  return found;
}

export function loadOrderIntoCart(
  ctx: DbContext,
  orderId: string,
  cartId: string,
  nowIso: string,
): CartDto {
  const order = listOrders(ctx).find((o) => o.id === orderId);
  if (order?.status !== 'pending') throw new Error('Order not found');
  const run = ctx.db.transaction(() => {
    clearCart(ctx, cartId, nowIso);
    if (order.customerId) {
      setCartCustomer(ctx, cartId, order.customerId, nowIso);
    }
    // The cart keeps one line per product, so a product written twice in the order is added up.
    const totals = new Map<string, Milli>();
    for (const { productId, qtyMilli } of order.items) {
      totals.set(productId, (totals.get(productId) ?? 0) + qtyMilli);
    }
    for (const [productId, qtyMilli] of totals) {
      upsertCartItem(ctx, cartId, productId, null, qtyMilli, nowIso);
    }
    updateOrderStatus(ctx, orderId, 'completed', nowIso);
  });
  run();
  return getCartDto(ctx, cartId);
}

