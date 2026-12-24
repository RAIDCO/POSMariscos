import { assertInt, divRoundHalfUp, type Cents, type Milli } from './money';

export interface Batch {
  id: string;
  receivedAt: string; // ISO-8601 UTC
  initialQtyMilli: Milli;
  remainingQtyMilli: Milli;
  costTotalCents: Cents;
}

export interface Allocation {
  batchId: string;
  qtyMilli: Milli;
  /** Cost of the consumed portion, proportional to the batch cost. */
  costCents: Cents;
}

export class InsufficientStockError extends Error {
  constructor(
    public readonly requestedMilli: Milli,
    public readonly availableMilli: Milli,
    productName?: string | undefined,
  ) {
    super(
      `Insufficient stock${productName ? ` of "${productName}"` : ''}: requested ${requestedMilli}, available ${availableMilli}`,
    );
    this.name = 'InsufficientStockError';
  }
}

/**
 * FIFO: consume the oldest batches first. Pure; does not mutate input.
 * Throws InsufficientStockError if stock is not enough (INV-01).
 */
export function allocateFifo(
  batches: readonly Batch[],
  qtyMilli: Milli,
  productName?: string | undefined,
): Allocation[] {
  assertInt(qtyMilli, 'qtyMilli');
  if (qtyMilli <= 0) throw new RangeError('qtyMilli must be > 0');

  const ordered = batches
    .filter((b) => b.remainingQtyMilli > 0)
    .sort((a, b) =>
      a.receivedAt === b.receivedAt
        ? a.id.localeCompare(b.id)
        : a.receivedAt.localeCompare(b.receivedAt),
    );

  const available = ordered.reduce((sum, b) => sum + b.remainingQtyMilli, 0);
  if (available < qtyMilli) throw new InsufficientStockError(qtyMilli, available, productName);

  const result: Allocation[] = [];
  let left = qtyMilli;
  for (const b of ordered) {
    if (left === 0) break;
    const take = Math.min(left, b.remainingQtyMilli);
    result.push({
      batchId: b.id,
      qtyMilli: take,
      costCents: divRoundHalfUp(b.costTotalCents * take, b.initialQtyMilli),
    });
    left -= take;
  }
  return result;
}

