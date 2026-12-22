import { assertInt, type Cents } from './money';

export interface LedgerEntry {
  kind: 'charge' | 'payment' | 'adjustment';
  /** charge > 0 increases debt; payment < 0 decreases it. */
  amountCents: Cents;
}

/** The balance is always derived from the ledger (INV-06). */
export function fiadoBalance(entries: readonly LedgerEntry[]): Cents {
  return entries.reduce((sum, e) => {
    assertInt(e.amountCents, 'amountCents');
    return sum + e.amountCents;
  }, 0);
}

export function makeCharge(amountCents: Cents): LedgerEntry {
  assertInt(amountCents, 'amountCents');
  if (amountCents <= 0) throw new RangeError('charge must be > 0');
  return { kind: 'charge', amountCents };
}

/** Partial payments allowed; overpaying the current debt is refused. */
export function makePayment(amountCents: Cents, currentBalanceCents: Cents): LedgerEntry {
  assertInt(amountCents, 'amountCents');
  if (amountCents <= 0) throw new RangeError('payment must be > 0');
  if (amountCents > currentBalanceCents) {
    throw new RangeError('payment exceeds current balance');
  }
  return { kind: 'payment', amountCents: -amountCents };
}

