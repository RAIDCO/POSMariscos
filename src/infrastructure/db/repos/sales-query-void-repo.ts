import type { PaymentDto, SaleDto, SaleItemDto } from '../../../application/types';
import { fiadoBalance } from '../../../domain/fiado';
import type { BaseUnit } from '../../../domain/format';
import type { Cents } from '../../../domain/money';
import type { PriceList } from '../../../domain/pricing';
import { type DbContext, recordAudit } from './outbox-audit-helper';

export function recomputeCustomerFiadoBalance(
  ctx: DbContext,
  customerId: string,
  nowIso: string,
): Cents {
  const rows = ctx.db
    .prepare(
      'SELECT kind, amount_cents FROM fiado_ledger WHERE customer_id = ? ORDER BY rowid ASC',
    )
    .all(customerId) as { kind: 'charge' | 'payment' | 'adjustment'; amount_cents: number }[];
  const balance = fiadoBalance(rows.map((r) => ({ kind: r.kind, amountCents: r.amount_cents })));
  ctx.db
    .prepare('UPDATE customers SET fiado_balance_cents = ?, updated_at = ? WHERE id = ?')
    .run(balance, nowIso, customerId);
  return balance;
}

export function getSaleById(ctx: DbContext, saleId: string): SaleDto | null {
  const row = ctx.db
    .prepare(
      `SELECT s.id, s.terminal_id, s.folio, s.worker_id, w.name AS worker_name,
              s.customer_id, cu.name AS customer_name, s.price_list, s.total_cents,
              s.status, s.voided_reason, s.voided_at, s.replaces_sale_id, s.created_at
       FROM sales s
       JOIN workers w ON w.id = s.worker_id
       LEFT JOIN customers cu ON cu.id = s.customer_id
       WHERE s.id = ?`,
    )
    .get(saleId) as
    | {
        id: string;
        terminal_id: string;
        folio: number;
        worker_id: string;
        worker_name: string;
        customer_id: string | null;
        customer_name: string | null;
        price_list: PriceList;
        total_cents: number;
        status: 'completed' | 'voided';
        voided_reason: string | null;
        voided_at: string | null;
        replaces_sale_id: string | null;
        created_at: string;
      }
    | undefined;

  if (!row) return null;

  const itemRows = ctx.db
    .prepare(
      `SELECT si.id, si.product_id, p.name AS product_name, p.base_unit,
              si.presentation_id, pr.name AS presentation_name,
              si.qty_milli, si.unit_price_cents, si.line_total_cents
       FROM sale_items si
       JOIN products p ON p.id = si.product_id
       LEFT JOIN presentations pr ON pr.id = si.presentation_id
       WHERE si.sale_id = ?`,
    )
    .all(saleId) as {
    id: string;
    product_id: string;
    product_name: string;
    base_unit: BaseUnit;
    presentation_id: string | null;
    presentation_name: string | null;
    qty_milli: number;
    unit_price_cents: number;
    line_total_cents: number;
  }[];

  const items: SaleItemDto[] = itemRows.map((ir) => {
    const batchesConsumed = ctx.db
      .prepare(
        `SELECT batch_id AS batchId, qty_milli AS qtyMilli, unit_cost_cents_per_unit AS unitCostCentsPerUnit
         FROM sale_item_batches
         WHERE sale_item_id = ?`,
      )
      .all(ir.id) as { batchId: string; qtyMilli: number; unitCostCentsPerUnit: number }[];

    return {
      id: ir.id,
      productId: ir.product_id,
      productName: ir.product_name,
      baseUnit: ir.base_unit,
      presentationId: ir.presentation_id,
      presentationName: ir.presentation_name,
      qtyMilli: ir.qty_milli,
      unitPriceCents: ir.unit_price_cents,
      lineTotalCents: ir.line_total_cents,
      batchesConsumed,
    };
  });

  const payments = ctx.db
    .prepare('SELECT id, method, amount_cents AS amountCents FROM payments WHERE sale_id = ?')
    .all(saleId) as PaymentDto[];

  return {
    id: row.id,
    terminalId: row.terminal_id,
    folio: row.folio,
    workerId: row.worker_id,
    workerName: row.worker_name,
    customerId: row.customer_id,
    customerName: row.customer_name,
    priceList: row.price_list,
    totalCents: row.total_cents,
    status: row.status,
    voidedReason: row.voided_reason,
    voidedAt: row.voided_at,
    replacesSaleId: row.replaces_sale_id,
    createdAt: row.created_at,
    items,
    payments,
  };
}

export function listSales(ctx: DbContext, limit = 50): SaleDto[] {
  const ids = ctx.db
    .prepare('SELECT id FROM sales ORDER BY folio DESC LIMIT ?')
    .all(limit) as { id: string }[];
  return ids.map((r) => getSaleById(ctx, r.id)).filter((s): s is SaleDto => s !== null);
}

/** Every sale of a period (a day, usually), newest first. */
export function listSalesInRange(ctx: DbContext, fromIso: string, toIso: string): SaleDto[] {
  const ids = ctx.db
    .prepare('SELECT id FROM sales WHERE created_at >= ? AND created_at < ? ORDER BY folio DESC')
    .all(fromIso, toIso) as { id: string }[];
  return ids.map((r) => getSaleById(ctx, r.id)).filter((s): s is SaleDto => s !== null);
}

export function voidSaleTransaction(
  ctx: DbContext,
  saleId: string,
  reason: string,
  workerId: string,
  nowIso: string,
): SaleDto {
  const run = ctx.db.transaction(() => {
    const existing = ctx.db
      .prepare('SELECT id, status, customer_id, total_cents FROM sales WHERE id = ?')
      .get(saleId) as
      | {
          id: string;
          status: 'completed' | 'voided';
          customer_id: string | null;
          total_cents: number;
        }
      | undefined;

    if (!existing) throw new Error(`Sale ${saleId} not found`);
    if (existing.status === 'voided') return;

    const batchConsumptions = ctx.db
      .prepare(
        `SELECT sib.batch_id, sib.qty_milli
         FROM sale_item_batches sib
         JOIN sale_items si ON si.id = sib.sale_item_id
         WHERE si.sale_id = ?`,
      )
      .all(saleId) as { batch_id: string; qty_milli: number }[];

    for (const bc of batchConsumptions) {
      ctx.db
        .prepare(
          `UPDATE batches
           SET remaining_qty_milli = remaining_qty_milli + ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(bc.qty_milli, nowIso, bc.batch_id);
    }

    if (existing.customer_id) {
      const fiadoCharges = ctx.db
        .prepare(`SELECT amount_cents FROM fiado_ledger WHERE sale_id = ? AND kind = 'charge'`)
        .all(saleId) as { amount_cents: number }[];

      for (const fc of fiadoCharges) {
        ctx.db
          .prepare(
            `INSERT INTO fiado_ledger (id, customer_id, sale_id, kind, amount_cents, method, created_at)
             VALUES (?, ?, ?, 'adjustment', ?, NULL, ?)`,
          )
          .run(ctx.idGen.nextId(), existing.customer_id, saleId, -fc.amount_cents, nowIso);
      }

      if (fiadoCharges.length > 0) {
        recomputeCustomerFiadoBalance(ctx, existing.customer_id, nowIso);
      }
    }

    ctx.db
      .prepare(
        `UPDATE sales
         SET status = 'voided', voided_reason = ?, voided_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(reason.trim(), nowIso, nowIso, saleId);

    recordAudit(ctx, {
      action: 'void_sale',
      entity: 'sale',
      entityId: saleId,
      workerId,
      pinUsed: true,
      detail: {
        before: { status: 'completed', totalCents: existing.total_cents },
        after: { status: 'voided', reason: reason.trim() },
        batchesRestored: batchConsumptions,
      },
      nowIso,
    });
  });

  run();
  const sale = getSaleById(ctx, saleId);
  if (!sale) throw new Error('Voided sale not found');
  return sale;
}

