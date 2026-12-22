import type { CashCutDto, ProfitReportDto } from '../../../application/types';
import { assertInt, divRoundHalfUp, MILLI_PER_UNIT, type Cents } from '../../../domain/money';
import type { PaymentMethod } from '../../../domain/pricing';
import type { DbContext } from './outbox-audit-helper';

function computeCashCutExpected(
  ctx: DbContext,
  openedAt: string,
  closedAt: string | null,
): { expectedCashSalesCents: Cents; expectedTransferCents: Cents; expectedCardCents: Cents } {
  const endClause = closedAt ? 'AND s.created_at <= ?' : '';
  const params = closedAt ? [openedAt, closedAt] : [openedAt];

  const paymentSums = ctx.db
    .prepare(
      `SELECT p.method, COALESCE(SUM(p.amount_cents), 0) AS sum_cents
       FROM payments p
       JOIN sales s ON s.id = p.sale_id
       WHERE s.status = 'completed' AND s.created_at >= ? ${endClause}
       GROUP BY p.method`,
    )
    .all(...params) as { method: PaymentMethod; sum_cents: number }[];

  const fiadoPaidSums = ctx.db
    .prepare(
      `SELECT method, COALESCE(SUM(ABS(amount_cents)), 0) AS sum_cents
       FROM fiado_ledger
       WHERE kind = 'payment' AND created_at >= ? ${closedAt ? 'AND created_at <= ?' : ''}
       GROUP BY method`,
    )
    .all(...params) as { method: 'cash' | 'transfer' | 'card' | null; sum_cents: number }[];

  let cashSales = 0;
  let transferSales = 0;
  let cardSales = 0;
  for (const r of paymentSums) {
    if (r.method === 'cash') cashSales += r.sum_cents;
    if (r.method === 'transfer') transferSales += r.sum_cents;
    if (r.method === 'card') cardSales += r.sum_cents;
  }
  for (const r of fiadoPaidSums) {
    if (r.method === 'cash') cashSales += r.sum_cents;
    if (r.method === 'transfer') transferSales += r.sum_cents;
    if (r.method === 'card') cardSales += r.sum_cents;
  }

  return {
    expectedCashSalesCents: cashSales,
    expectedTransferCents: transferSales,
    expectedCardCents: cardSales,
  };
}

function mapCashCutRow(
  ctx: DbContext,
  r: {
    id: string;
    terminal_id: string;
    worker_id: string;
    worker_name: string;
    status: 'open' | 'closed';
    opened_at: string;
    closed_at: string | null;
    opening_cash_cents: number;
    counted_cash_cents: number | null;
  },
): CashCutDto {
  const { expectedCashSalesCents, expectedTransferCents, expectedCardCents } = computeCashCutExpected(
    ctx,
    r.opened_at,
    r.closed_at,
  );
  const expectedCashCents = r.opening_cash_cents + expectedCashSalesCents;
  const differenceCents =
    r.counted_cash_cents !== null ? r.counted_cash_cents - expectedCashCents : null;

  return {
    id: r.id,
    terminalId: r.terminal_id,
    workerId: r.worker_id,
    workerName: r.worker_name,
    status: r.status,
    openedAt: r.opened_at,
    closedAt: r.closed_at,
    openingCashCents: r.opening_cash_cents,
    countedCashCents: r.counted_cash_cents,
    expectedCashCents,
    expectedTransferCents,
    expectedCardCents,
    differenceCents,
  };
}

export function getActiveCashCut(ctx: DbContext): CashCutDto | null {
  const row = ctx.db
    .prepare(
      `SELECT cc.id, cc.terminal_id, cc.worker_id, w.name AS worker_name,
              cc.status, cc.opened_at, cc.closed_at,
              cc.opening_cash_cents, cc.counted_cash_cents
       FROM cash_cuts cc
       JOIN workers w ON w.id = cc.worker_id
       WHERE cc.status = 'open'
       ORDER BY cc.opened_at DESC LIMIT 1`,
    )
    .get() as
    | {
        id: string;
        terminal_id: string;
        worker_id: string;
        worker_name: string;
        status: 'open' | 'closed';
        opened_at: string;
        closed_at: string | null;
        opening_cash_cents: number;
        counted_cash_cents: number | null;
      }
    | undefined;

  return row ? mapCashCutRow(ctx, row) : null;
}

export function listCashCuts(ctx: DbContext): CashCutDto[] {
  const rows = ctx.db
    .prepare(
      `SELECT cc.id, cc.terminal_id, cc.worker_id, w.name AS worker_name,
              cc.status, cc.opened_at, cc.closed_at,
              cc.opening_cash_cents, cc.counted_cash_cents
       FROM cash_cuts cc
       JOIN workers w ON w.id = cc.worker_id
       ORDER BY cc.opened_at DESC LIMIT 20`,
    )
    .all() as {
    id: string;
    terminal_id: string;
    worker_id: string;
    worker_name: string;
    status: 'open' | 'closed';
    opened_at: string;
    closed_at: string | null;
    opening_cash_cents: number;
    counted_cash_cents: number | null;
  }[];
  return rows.map((r) => mapCashCutRow(ctx, r));
}

export function openCashCut(
  ctx: DbContext,
  workerId: string,
  openingCashCents: Cents,
  nowIso: string,
): CashCutDto {
  assertInt(openingCashCents, 'openingCashCents');
  if (openingCashCents < 0) throw new RangeError('openingCashCents must be >= 0');
  if (getActiveCashCut(ctx)) {
    throw new Error('There is already an open cash cut');
  }
  const id = ctx.idGen.nextId();
  ctx.db
    .prepare(
      `INSERT INTO cash_cuts (
         id, terminal_id, worker_id, status, opened_at,
         opening_cash_cents, expected_cash_cents, expected_transfer_cents, updated_at
       ) VALUES (?, ?, ?, 'open', ?, ?, ?, 0, ?)`,
    )
    .run(id, ctx.terminalId, workerId, nowIso, openingCashCents, openingCashCents, nowIso);

  const created = getActiveCashCut(ctx);
  if (!created) throw new Error('Failed to load opened cash cut');
  return created;
}

export function closeCashCut(
  ctx: DbContext,
  cashCutId: string,
  countedCashCents: Cents,
  nowIso: string,
): CashCutDto {
  assertInt(countedCashCents, 'countedCashCents');
  if (countedCashCents < 0) throw new RangeError('countedCashCents must be >= 0');
  const active = getActiveCashCut(ctx);
  if (!active || active.id !== cashCutId) {
    throw new Error('Active cash cut not found');
  }

  const { expectedCashSalesCents, expectedTransferCents } = computeCashCutExpected(
    ctx,
    active.openedAt,
    nowIso,
  );
  const expectedCashCents = active.openingCashCents + expectedCashSalesCents;

  ctx.db
    .prepare(
      `UPDATE cash_cuts
       SET status = 'closed', closed_at = ?, counted_cash_cents = ?,
           expected_cash_cents = ?, expected_transfer_cents = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(nowIso, countedCashCents, expectedCashCents, expectedTransferCents, nowIso, cashCutId);

  const closed = listCashCuts(ctx).find((c) => c.id === cashCutId);
  if (!closed) throw new Error('Closed cash cut not found');
  return closed;
}

export function getProfitReport(ctx: DbContext): ProfitReportDto {
  const revRow = ctx.db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'completed' THEN total_cents ELSE 0 END), 0) AS total_rev,
         COALESCE(SUM(CASE WHEN status = 'completed' AND price_list = 'retail' THEN total_cents ELSE 0 END), 0) AS retail_rev,
         COALESCE(SUM(CASE WHEN status = 'completed' AND price_list = 'wholesale' THEN total_cents ELSE 0 END), 0) AS wholesale_rev,
         COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count,
         COALESCE(SUM(CASE WHEN status = 'voided' THEN 1 ELSE 0 END), 0) AS voided_count
       FROM sales`,
    )
    .get() as {
    total_rev: number;
    retail_rev: number;
    wholesale_rev: number;
    completed_count: number;
    voided_count: number;
  };

  const cogsRows = ctx.db
    .prepare(
      `SELECT sib.qty_milli, sib.unit_cost_cents_per_unit
       FROM sale_item_batches sib
       JOIN sale_items si ON si.id = sib.sale_item_id
       JOIN sales s ON s.id = si.sale_id
       WHERE s.status = 'completed'`,
    )
    .all() as { qty_milli: number; unit_cost_cents_per_unit: number }[];

  const costOfGoodsSoldCents = cogsRows.reduce(
    (sum, r) => sum + divRoundHalfUp(r.qty_milli * r.unit_cost_cents_per_unit, MILLI_PER_UNIT),
    0,
  );

  const shrinkageRows = ctx.db
    .prepare(
      `SELECT ABS(ia.qty_delta_milli) AS qty_milli, b.initial_qty_milli, b.cost_total_cents
       FROM inventory_adjustments ia
       JOIN batches b ON b.id = ia.batch_id
       WHERE ia.reason = 'shrinkage' AND ia.qty_delta_milli < 0`,
    )
    .all() as { qty_milli: number; initial_qty_milli: number; cost_total_cents: number }[];

  const shrinkageCostCents = shrinkageRows.reduce(
    (sum, r) => sum + divRoundHalfUp(r.cost_total_cents * r.qty_milli, r.initial_qty_milli),
    0,
  );

  const grossProfitCents = revRow.total_rev - costOfGoodsSoldCents;
  const netAfterShrinkageCents = grossProfitCents - shrinkageCostCents;

  const salesByWorker = ctx.db
    .prepare(
      `SELECT w.id AS workerId, w.name AS workerName,
              COUNT(s.id) AS salesCount,
              COALESCE(SUM(s.total_cents), 0) AS totalCents
       FROM workers w
       LEFT JOIN sales s ON s.worker_id = w.id AND s.status = 'completed'
       WHERE w.active = 1
       GROUP BY w.id, w.name
       ORDER BY totalCents DESC`,
    )
    .all() as {
    workerId: string;
    workerName: string;
    salesCount: number;
    totalCents: number;
  }[];

  return {
    totalRevenueCents: revRow.total_rev,
    retailRevenueCents: revRow.retail_rev,
    wholesaleRevenueCents: revRow.wholesale_rev,
    costOfGoodsSoldCents,
    grossProfitCents,
    shrinkageCostCents,
    netAfterShrinkageCents,
    salesCount: revRow.completed_count,
    voidedCount: revRow.voided_count,
    salesByWorker,
  };
}

