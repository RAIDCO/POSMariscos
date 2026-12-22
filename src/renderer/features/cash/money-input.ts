import { formatMxn, parsePesosToCents } from '../../../domain/format';

/** Cents, or null when it is not an amount. Accepts "$1,500.50". */
export function tryCents(input: string): number | null {
  try {
    return parsePesosToCents(input.replace(/[$,\s]/g, ''));
  } catch {
    return null;
  }
}

export function describeDifference(cents: number): {
  text: string;
  tone: string;
} {
  if (cents === 0) return { text: 'Cuadra exacto', tone: 'text-limon' };
  return cents > 0
    ? { text: `Sobran ${formatMxn(cents)}`, tone: 'text-mango' }
    : { text: `Faltan ${formatMxn(-cents)}`, tone: 'text-chile' };
}
