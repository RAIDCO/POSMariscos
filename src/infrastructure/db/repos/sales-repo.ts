import type { CompleteSaleInput, SaleDto } from '../../../application/types';
import { makeCharge } from '../../../domain/fiado';
import { allocateFifo, type Batch } from '../../../domain/fifo';
import { divRoundHalfUp, MILLI_PER_UNIT } from '../../../domain/money';
import { paymentsCoverTotal } from '../../../domain/pricing';
import { getCartDto } from './cart-repo';
import type { DbContext } from './outbox-audit-helper';
import {
  getSaleById,
  listSales,
  listSalesInRange,
  recomputeCustomerFiadoBalance,
  voidSaleTransaction,
} from './sales-query-void-repo';

export { getSaleById, listSales, listSalesInRange, recomputeCustomerFiadoBalance, voidSaleTransaction };

export function completeSaleTransaction(
  ctx: DbContext,
  input: CompleteSaleInput,
  nowIso: string,
): SaleDto {
  const run = ctx.db.transaction((): string => {
    const cart = getCartDto(ctx, input.cartId);
    if (cart.items.length === 0) {
      throw new Error('Cannot complete a sale with an empty cart');
    }

    // A product loaded from the list may not have a price yet. Giving it away takes a special price.
    const unpriced = cart.items.find(
      (item) => item.effectiveUnitPriceCents === 0 && item.unitPriceOverrideCents === null,
    );
    if (unpriced) throw new Error(`Product has no price: ${unpriced.productName}`);

    const totalCents = cart.items.reduce((sum, item) => sum + item.lineTotalCents, 0);
    if (!paymentsCoverTotal(input.payments, totalCents)) {
      throw new RangeError(`Payments do not match sale total (${totalCents} cents)`);
    }

    const fiadoPayments = input.payments.filter((p) => p.method === 'fiado');
    if (fiadoPayments.length > 0 && !cart.customerId) {
      throw new Error('A customer must be selected when selling on fiado');
    }

    const maxFolioRow = ctx.db
      .prepare('SELECT COALESCE(MAX(folio), 0) AS max_folio FROM sales WHERE terminal_id = ?')
      .get(ctx.terminalId) as { max_folio: number };
    const nextFolio = maxFolioRow.max_folio + 1;

    const saleId = ctx.idGen.nextId();
    ctx.db
      .prepare(
        `INSERT INTO sales (
           id, terminal_id, folio, worker_id, customer_id,
           price_list, total_cents, status, replaces_sale_id,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?)`,
      )
      .run(
        saleId,
        ctx.terminalId,
        nextFolio,
        cart.workerId,
        cart.customerId,
        cart.priceList,
        totalCents,
        input.replacesSaleId ?? null,
        nowIso,
        nowIso,
      );

    for (const item of cart.items) {
      const rawBatches = ctx.db
        .prepare(
          `SELECT id, received_at, initial_qty_milli, remaining_qty_milli, cost_total_cents
           FROM batches
           WHERE product_id = ? AND remaining_qty_milli > 0
           ORDER BY received_at ASC`,
        )
        .all(item.productId) as {
        id: string;
        received_at: string;
        initial_qty_milli: number;
        remaining_qty_milli: number;
        cost_total_cents: number;
      }[];

      const domainBatches: Batch[] = rawBatches.map((b) => ({
        id: b.id,
        receivedAt: b.received_at,
        initialQtyMilli: b.initial_qty_milli,
        remainingQtyMilli: b.remaining_qty_milli,
        costTotalCents: b.cost_total_cents,
      }));

      const allocations = allocateFifo(domainBatches, item.qtyMilli, item.productName);

      const saleItemId = ctx.idGen.nextId();
      ctx.db
        .prepare(
          `INSERT INTO sale_items (
             id, sale_id, product_id, presentation_id,
             qty_milli, unit_price_cents, line_total_cents
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          saleItemId,
          saleId,
          item.productId,
          item.presentationId,
          item.qtyMilli,
          item.effectiveUnitPriceCents,
          item.lineTotalCents,
        );

      for (const alloc of allocations) {
        const matchedBatch = rawBatches.find((b) => b.id === alloc.batchId);
        const unitCostCentsPerUnit = matchedBatch
          ? divRoundHalfUp(
              matchedBatch.cost_total_cents * MILLI_PER_UNIT,
              matchedBatch.initial_qty_milli,
            )
          : 0;

        ctx.db
          .prepare(
            `UPDATE batches
             SET remaining_qty_milli = remaining_qty_milli - ?, updated_at = ?
             WHERE id = ?`,
          )
          .run(alloc.qtyMilli, nowIso, alloc.batchId);

        ctx.db
          .prepare(
            `INSERT INTO sale_item_batches (
               id, sale_item_id, batch_id, qty_milli, unit_cost_cents_per_unit
             ) VALUES (?, ?, ?, ?, ?)`,
          )
          .run(ctx.idGen.nextId(), saleItemId, alloc.batchId, alloc.qtyMilli, unitCostCentsPerUnit);
      }
    }

    for (const p of input.payments) {
      ctx.db
        .prepare(
          `INSERT INTO payments (id, sale_id, method, amount_cents, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(ctx.idGen.nextId(), saleId, p.method, p.amountCents, nowIso);

      if (p.method === 'fiado' && cart.customerId) {
        const charge = makeCharge(p.amountCents);
        ctx.db
          .prepare(
            `INSERT INTO fiado_ledger (id, customer_id, sale_id, kind, amount_cents, method, created_at)
             VALUES (?, ?, ?, ?, ?, NULL, ?)`,
          )
          .run(ctx.idGen.nextId(), cart.customerId, saleId, charge.kind, charge.amountCents, nowIso);
      }
    }

    if (cart.customerId && fiadoPayments.length > 0) {
      recomputeCustomerFiadoBalance(ctx, cart.customerId, nowIso);
    }

    ctx.db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);
    ctx.db
      .prepare('UPDATE carts SET customer_id = NULL, price_list = ?, updated_at = ? WHERE id = ?')
      .run('retail', nowIso, cart.id);

    return saleId;
  });

  const saleId = run();
  const sale = getSaleById(ctx, saleId);
  if (!sale) throw new Error('Completed sale not found after transaction');
  return sale;
}

