import type { DateRangeInput } from '../../../application/store-types';
import type { ProfitReportDto } from '../../../application/types';
import { divRoundHalfUp, MILLI_PER_UNIT } from '../../../domain/money';
import type { DbContext } from './outbox-audit-helper';

/** ISO strings compare in time order, so these stand in for "since ever" and "until forever". */
const EVER = { from: '0000', to: '9999' };

export function getProfitReport(ctx: DbContext, range?: DateRangeInput): ProfitReportDto {
  const period = [range?.fromIso ?? EVER.from, range?.toIso ?? EVER.to];

  const revRow = ctx.db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'completed' THEN total_cents ELSE 0 END), 0) AS total_rev,
         COALESCE(SUM(CASE WHEN status = 'completed' AND price_list = 'retail' THEN total_cents ELSE 0 END), 0) AS retail_rev,
         COALESCE(SUM(CASE WHEN status = 'completed' AND price_list = 'wholesale' THEN total_cents ELSE 0 END), 0) AS wholesale_rev,
         COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count,
         COALESCE(SUM(CASE WHEN status = 'voided' THEN 1 ELSE 0 END), 0) AS voided_count
       FROM sales
       WHERE created_at >= ? AND created_at < ?`,
    )
    .get(...period) as {
    total_rev: number;
    retail_rev: number;
    wholesale_rev: number;
    completed_count: number;
    voided_count: number;
  };

  const cogsRows = ctx.db
    .prepare(
      `SELECT sib.qty_milli, sib.unit_cost_cents_per_unit, si.unit_price_cents
       FROM sale_item_batches sib
       JOIN sale_items si ON si.id = sib.sale_item_id
       JOIN sales s ON s.id = si.sale_id
       WHERE s.status = 'completed' AND s.created_at >= ? AND s.created_at < ?`,
    )
    .all(...period) as {
    qty_milli: number;
    unit_cost_cents_per_unit: number;
    unit_price_cents: number;
  }[];

  const costOfGoodsSoldCents = cogsRows.reduce(
    (sum, r) => sum + divRoundHalfUp(r.qty_milli * r.unit_cost_cents_per_unit, MILLI_PER_UNIT),
    0,
  );

  // Nobody wrote down what these cost, so all of their price looks like profit.
  const revenueWithoutCostCents = cogsRows
    .filter((r) => r.unit_cost_cents_per_unit === 0)
    .reduce((sum, r) => sum + divRoundHalfUp(r.qty_milli * r.unit_price_cents, MILLI_PER_UNIT), 0);

  const shrinkageRows = ctx.db
    .prepare(
      `SELECT ABS(ia.qty_delta_milli) AS qty_milli, b.initial_qty_milli, b.cost_total_cents
       FROM inventory_adjustments ia
       JOIN batches b ON b.id = ia.batch_id
       WHERE ia.reason = 'shrinkage' AND ia.qty_delta_milli < 0
         AND ia.created_at >= ? AND ia.created_at < ?`,
    )
    .all(...period) as { qty_milli: number; initial_qty_milli: number; cost_total_cents: number }[];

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
         AND s.created_at >= ? AND s.created_at < ?
       GROUP BY w.id, w.name
       HAVING w.active = 1 OR COUNT(s.id) > 0
       ORDER BY totalCents DESC`,
    )
    .all(...period) as {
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
    revenueWithoutCostCents,
    grossProfitCents,
    shrinkageCostCents,
    netAfterShrinkageCents,
    salesCount: revRow.completed_count,
    voidedCount: revRow.voided_count,
    salesByWorker,
  };
}

