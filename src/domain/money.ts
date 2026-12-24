/**
 * Money is integer centavos. Quantities are integer milli-units
 * (1 kg = 1000, 1 piece = 1000). No floats anywhere in this layer.
 */
export type Cents = number;
export type Milli = number;

export const MILLI_PER_UNIT = 1000;

/**
 * More than this shop will ever see in one line. A barcode that lands in a weight or a price box
 * (13 digits) is then simply not a valid amount, and quantity x price always fits in an integer.
 */
export const MAX_QTY_MILLI: Milli = 9_999_999;
export const MAX_CENTS: Cents = 99_999_999;

export function assertInt(n: number, label: string): void {
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${label} must be a safe integer, got ${n}`);
  }
}

/** Round num/den to nearest integer, halves away from zero. den must be > 0. */
export function divRoundHalfUp(num: number, den: number): number {
  assertInt(num, 'numerator');
  assertInt(den, 'denominator');
  if (den <= 0) throw new RangeError('denominator must be > 0');
  const sign = num < 0 ? -1 : 1;
  const abs = Math.abs(num);
  return sign * Math.floor((2 * abs + den) / (2 * den));
}

/** The one place a sale line total is computed: round(qty * unitPrice / 1000). */
export function lineTotal(qtyMilli: Milli, unitPriceCents: Cents): Cents {
  assertInt(qtyMilli, 'qtyMilli');
  assertInt(unitPriceCents, 'unitPriceCents');
  if (qtyMilli <= 0) throw new RangeError('qtyMilli must be > 0');
  if (unitPriceCents < 0) throw new RangeError('unitPriceCents must be >= 0');
  return divRoundHalfUp(qtyMilli * unitPriceCents, MILLI_PER_UNIT);
}

