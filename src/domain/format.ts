import {
  assertInt,
  type Cents,
  MAX_CENTS,
  MAX_QTY_MILLI,
  type Milli,
  MILLI_PER_UNIT,
} from './money';

export type BaseUnit = 'kg' | 'piece';

/** Format integer centavos as Mexican Peso string, e.g. 18950 -> "$189.50". */
export function formatMxn(cents: Cents): string {
  assertInt(cents, 'cents');
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const pesos = Math.floor(abs / 100);
  const centavos = abs % 100;
  const pesosFormatted = pesos.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = negative ? '-' : '';
  return `${sign}$${pesosFormatted}.${String(centavos).padStart(2, '0')}`;
}

/** Format milli-units into human-readable quantity with unit, e.g. 2350 kg -> "2.35 kg". */
export function formatQty(qtyMilli: Milli, unit: BaseUnit): string {
  assertInt(qtyMilli, 'qtyMilli');
  const negative = qtyMilli < 0;
  const abs = Math.abs(qtyMilli);
  const whole = Math.floor(abs / MILLI_PER_UNIT);
  const frac = abs % MILLI_PER_UNIT;
  const sign = negative ? '-' : '';
  const unitLabel = unit === 'kg' ? 'kg' : 'pza';

  if (frac === 0) {
    return `${sign}${whole} ${unitLabel}`;
  }
  const fracStr = String(frac).padStart(3, '0').replace(/0+$/, '');
  return `${sign}${whole}.${fracStr} ${unitLabel}`;
}

/** Parse a user-entered decimal string (e.g. "189.50") into integer centavos without float drift. */
export function parsePesosToCents(input: string): Cents {
  const trimmed = input.trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) {
    throw new RangeError(`Invalid money amount: "${input}"`);
  }
  const pesos = Number(match[1]);
  const fracRaw = match[2] ?? '';
  const centavos = Number(fracRaw.padEnd(2, '0'));
  const total = pesos * 100 + centavos;
  if (total > MAX_CENTS) throw new RangeError(`Invalid money amount: "${input}"`);
  return total;
}

/** Parse a user-entered quantity string (e.g. "2.35" or "1.250") into integer milli-units. */
export function parseQtyToMilli(input: string): Milli {
  const trimmed = input.trim();
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(trimmed);
  if (!match) {
    throw new RangeError(`Invalid quantity: "${input}"`);
  }
  const whole = Number(match[1]);
  const fracRaw = match[2] ?? '';
  const milli = Number(fracRaw.padEnd(3, '0'));
  const total = whole * MILLI_PER_UNIT + milli;
  if (total <= 0) {
    throw new RangeError('Quantity must be greater than zero');
  }
  if (total > MAX_QTY_MILLI) throw new RangeError(`Invalid quantity: "${input}"`);
  return total;
}

