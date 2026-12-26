import type { AdjustInventoryInput, ReceivePurchaseInput } from '../../../application/types';
import { allocateFifo, type Batch } from '../../../domain/fifo';
import { assertInt, divRoundHalfUp, type Milli } from '../../../domain/money';
import { type DbContext, recordAudit } from './outbox-audit-helper';

export function receivePurchase(
  ctx: DbContext,
  input: ReceivePurchaseInput,
  nowIso: string,
): { purchaseId: string; batchIds: string[] } {
  if (input.lines.length === 0) {
    throw new RangeError('Purchase must contain at least one line');
  }

  const purchaseId = ctx.idGen.nextId();
  const batchIds: string[] = [];

  const run = ctx.db.transaction(() => {
    let totalCostCents = 0;
    for (const l of input.lines) {
      assertInt(l.qtyMilli, 'qtyMilli');
      assertInt(l.costTotalCents, 'costTotalCents');
      if (l.qtyMilli <= 0) throw new RangeError('Purchase line qtyMilli must be > 0');
      if (l.costTotalCents < 0) throw new RangeError('Purchase line costTotalCents must be >= 0');
      totalCostCents += l.costTotalCents;
    }

    ctx.db
      .prepare(
        `INSERT INTO purchases (id, supplier_id, purchased_at, total_cost_cents, updated_at)
         VALUES (?, NULL, ?, ?, ?)`,
      )
      .run(purchaseId, nowIso, totalCostCents, nowIso);

    for (const l of input.lines) {
      const batchId = ctx.idGen.nextId();
      batchIds.push(batchId);
      ctx.db
        .prepare(
          `INSERT INTO batches (
             id, product_id, purchase_id, presentation_id,
             received_at, initial_qty_milli, remaining_qty_milli,
             cost_total_cents, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          batchId,
          l.productId,
          purchaseId,
          l.presentationId ?? null,
          nowIso,
          l.qtyMilli,
          l.qtyMilli,
          l.costTotalCents,
          nowIso,
        );
    }
  });

  run();
  return { purchaseId, batchIds };
}

/** Writes down the difference between what there is and what the books say. */
export function setStock(
  ctx: DbContext,
  productId: string,
  stockMilli: Milli,
  workerId: string,
  nowIso: string,
): void {
  assertInt(stockMilli, 'stockMilli');
  const books = ctx.db
    .prepare('SELECT COALESCE(SUM(remaining_qty_milli), 0) AS qty FROM batches WHERE product_id = ?')
    .get(productId) as { qty: number };
  const qtyDeltaMilli = stockMilli - books.qty;
  if (qtyDeltaMilli === 0) return;
  adjustInventory(ctx, { productId, qtyDeltaMilli, reason: 'count_fix', workerId }, nowIso);
}

/** `byOwner` is false only for the first count of a product, which the counter may do. */
export function adjustInventory(
  ctx: DbContext,
  input: AdjustInventoryInput,
  nowIso: string,
  byOwner = true,
): void {
  assertInt(input.qtyDeltaMilli, 'qtyDeltaMilli');
  if (input.qtyDeltaMilli === 0) {
    throw new RangeError('qtyDeltaMilli cannot be 0');
  }

  const run = ctx.db.transaction(() => {
    if (input.qtyDeltaMilli < 0) {
      const needed = Math.abs(input.qtyDeltaMilli);
      const rawBatches = ctx.db
        .prepare(
          `SELECT id, received_at, initial_qty_milli, remaining_qty_milli, cost_total_cents
           FROM batches
           WHERE product_id = ? AND remaining_qty_milli > 0
           ORDER BY received_at ASC`,
        )
        .all(input.productId) as {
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

      const allocations = allocateFifo(domainBatches, needed);
      for (const alloc of allocations) {
        ctx.db
          .prepare(
            `UPDATE batches
             SET remaining_qty_milli = remaining_qty_milli - ?, updated_at = ?
             WHERE id = ?`,
          )
          .run(alloc.qtyMilli, nowIso, alloc.batchId);

        ctx.db
          .prepare(
            `INSERT INTO inventory_adjustments (
               id, product_id, batch_id, qty_delta_milli, reason, note,
               worker_id, terminal_id, pin_used, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            ctx.idGen.nextId(),
            input.productId,
            alloc.batchId,
            -alloc.qtyMilli,
            input.reason,
            input.note ?? null,
            input.workerId,
            ctx.terminalId,
            byOwner ? 1 : 0,
            nowIso,
          );
      }
    } else {
      const latestBatch = ctx.db
        .prepare(
          `SELECT initial_qty_milli, cost_total_cents
           FROM batches
           WHERE product_id = ?
           ORDER BY received_at DESC LIMIT 1`,
        )
        .get(input.productId) as
        | { initial_qty_milli: number; cost_total_cents: number }
        | undefined;

      const estimatedCostCents = latestBatch
        ? divRoundHalfUp(
            latestBatch.cost_total_cents * input.qtyDeltaMilli,
            latestBatch.initial_qty_milli,
          )
        : 0;

      const batchId = ctx.idGen.nextId();
      ctx.db
        .prepare(
          `INSERT INTO batches (
             id, product_id, purchase_id, presentation_id,
             received_at, initial_qty_milli, remaining_qty_milli,
             cost_total_cents, updated_at
           ) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
        )
        .run(
          batchId,
          input.productId,
          nowIso,
          input.qtyDeltaMilli,
          input.qtyDeltaMilli,
          estimatedCostCents,
          nowIso,
        );

      ctx.db
        .prepare(
          `INSERT INTO inventory_adjustments (
             id, product_id, batch_id, qty_delta_milli, reason, note,
             worker_id, terminal_id, pin_used, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          ctx.idGen.nextId(),
          input.productId,
          batchId,
          input.qtyDeltaMilli,
          input.reason,
          input.note ?? null,
          input.workerId,
          ctx.terminalId,
          byOwner ? 1 : 0,
          nowIso,
        );
    }

    if (byOwner) {
      recordAudit(ctx, {
        action: 'inventory_adjustment',
        entity: 'product',
        entityId: input.productId,
        workerId: input.workerId,
        pinUsed: true,
        detail: {
          qtyDeltaMilli: input.qtyDeltaMilli,
          reason: input.reason,
          note: input.note ?? null,
        },
        nowIso,
      });
    }
  });

  run();
}

