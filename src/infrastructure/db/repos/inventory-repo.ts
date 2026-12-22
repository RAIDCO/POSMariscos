import type {
  AdjustInventoryInput,
  BatchDto,
  ReceivePurchaseInput,
  SupplierDto,
} from '../../../application/types';
import { daysInStock, isAging } from '../../../domain/aging';
import { allocateFifo, type Batch } from '../../../domain/fifo';
import type { BaseUnit } from '../../../domain/format';
import { assertInt, divRoundHalfUp, MILLI_PER_UNIT } from '../../../domain/money';
import { type DbContext, enqueueOutbox, recordAudit } from './outbox-audit-helper';

interface RawBatchRow {
  id: string;
  product_id: string;
  product_name?: string;
  base_unit?: BaseUnit;
  purchase_id: string | null;
  presentation_id: string | null;
  presentation_name?: string | null;
  received_at: string;
  expires_at: string | null;
  initial_qty_milli: number;
  remaining_qty_milli: number;
  cost_total_cents: number;
}

export function listSuppliers(ctx: DbContext): SupplierDto[] {
  return ctx.db
    .prepare('SELECT id, name, phone FROM suppliers ORDER BY name ASC')
    .all() as SupplierDto[];
}

export function createSupplier(
  ctx: DbContext,
  name: string,
  phone: string | null,
  nowIso: string,
): SupplierDto {
  const id = ctx.idGen.nextId();
  ctx.db
    .prepare('INSERT INTO suppliers (id, name, phone, updated_at) VALUES (?, ?, ?, ?)')
    .run(id, name.trim(), phone, nowIso);
  return { id, name: name.trim(), phone };
}

export function listActiveBatches(ctx: DbContext, nowMs: number): BatchDto[] {
  const rows = ctx.db
    .prepare(
      `SELECT b.id, b.product_id, p.name AS product_name, p.base_unit, p.max_days_in_stock,
              b.purchase_id, b.presentation_id, pr.name AS presentation_name,
              b.received_at, b.expires_at, b.initial_qty_milli, b.remaining_qty_milli, b.cost_total_cents
       FROM batches b
       JOIN products p ON p.id = b.product_id
       LEFT JOIN presentations pr ON pr.id = b.presentation_id
       WHERE b.remaining_qty_milli > 0
       ORDER BY b.received_at ASC`,
    )
    .all() as (RawBatchRow & { max_days_in_stock: number | null })[];

  return rows.map((r) => ({
    id: r.id,
    productId: r.product_id,
    productName: r.product_name ?? '',
    baseUnit: r.base_unit ?? 'kg',
    purchaseId: r.purchase_id,
    presentationId: r.presentation_id,
    presentationName: r.presentation_name ?? null,
    receivedAt: r.received_at,
    expiresAt: r.expires_at,
    initialQtyMilli: r.initial_qty_milli,
    remainingQtyMilli: r.remaining_qty_milli,
    costTotalCents: r.cost_total_cents,
    costPerUnitCents: divRoundHalfUp(r.cost_total_cents * MILLI_PER_UNIT, r.initial_qty_milli),
    daysInStock: daysInStock(r.received_at, nowMs),
    isAging: isAging(r.received_at, r.max_days_in_stock, nowMs),
  }));
}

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
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(purchaseId, input.supplierId ?? null, nowIso, totalCostCents, nowIso);

    for (const l of input.lines) {
      const batchId = ctx.idGen.nextId();
      batchIds.push(batchId);
      ctx.db
        .prepare(
          `INSERT INTO batches (
             id, product_id, purchase_id, presentation_id,
             received_at, expires_at, initial_qty_milli, remaining_qty_milli,
             cost_total_cents, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          batchId,
          l.productId,
          purchaseId,
          l.presentationId ?? null,
          nowIso,
          l.expiresAt ?? null,
          l.qtyMilli,
          l.qtyMilli,
          l.costTotalCents,
          nowIso,
        );
    }

    enqueueOutbox(ctx, 'purchases', purchaseId, 'UPSERT', { purchaseId, ...input }, nowIso);
  });

  run();
  return { purchaseId, batchIds };
}

export function adjustInventory(
  ctx: DbContext,
  input: AdjustInventoryInput,
  pinUsed: boolean,
  nowIso: string,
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
            pinUsed ? 1 : 0,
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
             received_at, expires_at, initial_qty_milli, remaining_qty_milli,
             cost_total_cents, updated_at
           ) VALUES (?, ?, NULL, NULL, ?, NULL, ?, ?, ?, ?)`,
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
          pinUsed ? 1 : 0,
          nowIso,
        );
    }

    if (pinUsed) {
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

