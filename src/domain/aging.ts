const MS_PER_DAY = 86_400_000;

/**
 * Days since the oldest batch that still has stock arrived.
 * `nowMs` is injected: the domain never reads the clock.
 */
export function daysInStock(oldestReceivedAtIso: string, nowMs: number): number {
  const received = Date.parse(oldestReceivedAtIso);
  if (Number.isNaN(received)) throw new RangeError('invalid date');
  return Math.floor((nowMs - received) / MS_PER_DAY);
}

export function isAging(
  oldestReceivedAtIso: string,
  maxDaysInStock: number | null,
  nowMs: number,
): boolean {
  if (maxDaysInStock === null) return false;
  return daysInStock(oldestReceivedAtIso, nowMs) > maxDaysInStock;
}

