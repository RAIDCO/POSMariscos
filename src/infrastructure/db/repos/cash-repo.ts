import type { CashCutDto, CashMovementDto } from '../../../application/types';
import { assertInt, type Cents } from '../../../domain/money';
import type { PaymentMethod } from '../../../domain/pricing';
import type { DbContext } from './outbox-audit-helper';

interface CashCutRow {
  id: string;
  terminal_id: string;
  worker_id: string;
  worker_name: string;
  status: 'open' | 'closed';
  opened_at: string;
  closed_at: string | null;
  opening_cash_cents: number;
  counted_cash_cents: number | null;
  expected_cash_cents: number;
  expected_transfer_cents: number;
  expected_card_cents: number;
}

type MethodSums = Record<'cash' | 'transfer' | 'card', Cents>;

const CUT_SELECT = `
  SELECT cc.id, cc.terminal_id, cc.worker_id, w.name AS worker_name,
         cc.status, cc.opened_at, cc.closed_at, cc.opening_cash_cents, cc.counted_cash_cents,
         cc.expected_cash_cents, cc.expected_transfer_cents, cc.expected_card_cents
  FROM cash_cuts cc
  JOIN workers w ON w.id = cc.worker_id`;

/** Money received by method since the drawer was opened: sales, fiado payments, minus refunds. */
function sumByMethodSince(ctx: DbContext, openedAt: string): MethodSums {
  const sums: MethodSums = { cash: 0, transfer: 0, card: 0 };
  const add = (rows: { method: PaymentMethod | null; sum_cents: number }[], sign: 1 | -1) => {
    for (const r of rows) {
      if (r.method && r.method !== 'fiado') sums[r.method] += sign * r.sum_cents;
    }
  };

  add(
    ctx.db
      .prepare(
        `SELECT p.method, SUM(p.amount_cents) AS sum_cents
         FROM payments p JOIN sales s ON s.id = p.sale_id
         WHERE s.status = 'completed' AND s.created_at >= ?
         GROUP BY p.method`,
      )
      .all(openedAt) as { method: PaymentMethod; sum_cents: number }[],
    1,
  );
  add(
    ctx.db
      .prepare(
        `SELECT method, SUM(ABS(amount_cents)) AS sum_cents
         FROM fiado_ledger
         WHERE kind = 'payment' AND created_at >= ?
         GROUP BY method`,
      )
      .all(openedAt) as { method: PaymentMethod | null; sum_cents: number }[],
    1,
  );
  // A sale from an earlier shift cancelled today: the money leaves today's drawer.
  add(
    ctx.db
      .prepare(
        `SELECT p.method, SUM(p.amount_cents) AS sum_cents
         FROM payments p JOIN sales s ON s.id = p.sale_id
         WHERE s.status = 'voided' AND s.created_at < ? AND s.voided_at >= ?
         GROUP BY p.method`,
      )
      .all(openedAt, openedAt) as { method: PaymentMethod; sum_cents: number }[],
    -1,
  );
  return sums;
}

function listMovements(ctx: DbContext, cashCutId: string): CashMovementDto[] {
  return ctx.db
    .prepare(
      `SELECT m.id, m.direction, m.amount_cents AS amountCents, m.concept,
              w.name AS workerName, m.created_at AS createdAt
       FROM cash_movements m
       LEFT JOIN workers w ON w.id = m.worker_id
       WHERE m.cash_cut_id = ?
       ORDER BY m.rowid DESC`,
    )
    .all(cashCutId) as CashMovementDto[];
}

function mapCashCutRow(ctx: DbContext, r: CashCutRow): CashCutDto {
  const movements = listMovements(ctx, r.id);
  const total = (direction: 'in' | 'out') =>
    movements.filter((m) => m.direction === direction).reduce((sum, m) => sum + m.amountCents, 0);
  const cashInCents = total('in');
  const cashOutCents = total('out');

  // A closed cut is history: what was expected that night never changes afterwards.
  let expectedCashCents = r.expected_cash_cents;
  let expectedTransferCents = r.expected_transfer_cents;
  let expectedCardCents = r.expected_card_cents;
  if (r.status === 'open') {
    const sums = sumByMethodSince(ctx, r.opened_at);
    expectedCashCents = r.opening_cash_cents + sums.cash + cashInCents - cashOutCents;
    expectedTransferCents = sums.transfer;
    expectedCardCents = sums.card;
  }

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
    cashInCents,
    cashOutCents,
    movements,
    differenceCents:
      r.counted_cash_cents !== null ? r.counted_cash_cents - expectedCashCents : null,
  };
}

export function getActiveCashCut(ctx: DbContext): CashCutDto | null {
  const row = ctx.db
    .prepare(`${CUT_SELECT} WHERE cc.status = 'open' ORDER BY cc.opened_at DESC LIMIT 1`)
    .get() as CashCutRow | undefined;
  return row ? mapCashCutRow(ctx, row) : null;
}

export function listCashCuts(ctx: DbContext): CashCutDto[] {
  const rows = ctx.db
    .prepare(`${CUT_SELECT} ORDER BY cc.opened_at DESC LIMIT 30`)
    .all() as CashCutRow[];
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
  ctx.db
    .prepare(
      `INSERT INTO cash_cuts (
         id, terminal_id, worker_id, status, opened_at,
         opening_cash_cents, expected_cash_cents, expected_transfer_cents, updated_at
       ) VALUES (?, ?, ?, 'open', ?, ?, ?, 0, ?)`,
    )
    .run(
      ctx.idGen.nextId(),
      ctx.terminalId,
      workerId,
      nowIso,
      openingCashCents,
      openingCashCents,
      nowIso,
    );

  const created = getActiveCashCut(ctx);
  if (!created) throw new Error('Failed to load opened cash cut');
  return created;
}

/** Cash that enters or leaves the drawer without being a sale. Always tied to the open cut. */
export function addCashMovement(
  ctx: DbContext,
  input: { direction: 'in' | 'out'; amountCents: Cents; concept: string; workerId: string },
  nowIso: string,
): CashCutDto {
  assertInt(input.amountCents, 'amountCents');
  if (input.amountCents <= 0) throw new RangeError('Cash movement must be > 0');
  const active = getActiveCashCut(ctx);
  if (!active) throw new Error('Active cash cut not found');
  if (input.direction === 'out' && input.amountCents > active.expectedCashCents) {
    throw new RangeError('Cash movement exceeds drawer cash');
  }
  ctx.db
    .prepare(
      `INSERT INTO cash_movements (id, cash_cut_id, direction, amount_cents, concept, worker_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      ctx.idGen.nextId(),
      active.id,
      input.direction,
      input.amountCents,
      input.concept.trim(),
      input.workerId,
      nowIso,
    );
  const updated = getActiveCashCut(ctx);
  if (!updated) throw new Error('Active cash cut not found');
  return updated;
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

  ctx.db
    .prepare(
      `UPDATE cash_cuts
       SET status = 'closed', closed_at = ?, counted_cash_cents = ?,
           expected_cash_cents = ?, expected_transfer_cents = ?, expected_card_cents = ?,
           updated_at = ?
       WHERE id = ?`,
    )
    .run(
      nowIso,
      countedCashCents,
      active.expectedCashCents,
      active.expectedTransferCents,
      active.expectedCardCents,
      nowIso,
      cashCutId,
    );

  const closed = listCashCuts(ctx).find((c) => c.id === cashCutId);
  if (!closed) throw new Error('Closed cash cut not found');
  return closed;
}
