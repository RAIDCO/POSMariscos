import { formatMxn, parsePesosToCents } from '../../../domain/format';
import type { PaymentLine } from '../../../domain/pricing';

export type PaymentMode = 'cash' | 'transfer' | 'card' | 'fiado' | 'mixed';

export interface CheckoutInputs {
  cashTendered: string;
  mixedCash: string;
  mixedTransfer: string;
  mixedCard: string;
  mixedFiado: string;
}

export type CheckoutEvaluation =
  | { ok: true; payments: PaymentLine[]; changeCents: number }
  | { ok: false; reason: string; shortfallCents?: number | undefined };

/** Round amounts a customer would hand over in bills, smallest first and never below the total. */
export function suggestCash(totalCents: number): number[] {
  const amounts = [50_00, 100_00, 200_00, 500_00, 1000_00].map(
    (bill) => Math.ceil(totalCents / bill) * bill,
  );
  return [...new Set(amounts)].sort((a, b) => a - b);
}

function parseOptional(input: string): number | null {
  const trimmed = input.trim().replace(/[$,\s]/g, '');
  if (trimmed === '') return 0;
  try {
    return parsePesosToCents(trimmed);
  } catch {
    return null;
  }
}

/**
 * Decides whether the sale can be confirmed and with which payment lines.
 * The backend re-checks INV-03 (payments == total); this keeps the counter from
 * confirming a cash sale when the customer handed over less than the total.
 */
export function evaluateCheckout(
  mode: PaymentMode,
  totalCents: number,
  hasCustomer: boolean,
  inputs: CheckoutInputs,
): CheckoutEvaluation {
  if (totalCents <= 0) return { ok: false, reason: 'No hay nada que cobrar.' };

  if (mode === 'cash') {
    const tendered =
      inputs.cashTendered.trim() === '' ? totalCents : parseOptional(inputs.cashTendered);
    if (tendered === null)
      return { ok: false, reason: 'Escribe cuánto te dieron, por ejemplo 500.' };
    if (tendered < totalCents) {
      return {
        ok: false,
        reason: `Faltan ${formatMxn(totalCents - tendered)}`,
        shortfallCents: totalCents - tendered,
      };
    }
    return {
      ok: true,
      payments: [{ method: 'cash', amountCents: totalCents }],
      changeCents: tendered - totalCents,
    };
  }

  if (mode === 'transfer') {
    return {
      ok: true,
      payments: [{ method: 'transfer', amountCents: totalCents }],
      changeCents: 0,
    };
  }

  if (mode === 'card') {
    return { ok: true, payments: [{ method: 'card', amountCents: totalCents }], changeCents: 0 };
  }

  if (mode === 'fiado') {
    if (!hasCustomer) {
      return { ok: false, reason: 'Elige a quién se le anota.' };
    }
    return { ok: true, payments: [{ method: 'fiado', amountCents: totalCents }], changeCents: 0 };
  }

  const cash = parseOptional(inputs.mixedCash);
  const transfer = parseOptional(inputs.mixedTransfer);
  const card = parseOptional(inputs.mixedCard);
  const fiado = parseOptional(inputs.mixedFiado);
  if (cash === null || transfer === null || card === null || fiado === null) {
    return { ok: false, reason: 'Revisa los montos: usa números como 150 o 150.50.' };
  }
  if (fiado > 0 && !hasCustomer) {
    return { ok: false, reason: 'Elige a quién se le anota la parte a fiado.' };
  }
  const sum = cash + transfer + card + fiado;
  if (sum < totalCents) {
    return {
      ok: false,
      reason: `Faltan ${formatMxn(totalCents - sum)}`,
      shortfallCents: totalCents - sum,
    };
  }
  if (sum > totalCents) {
    return { ok: false, reason: `Sobran ${formatMxn(sum - totalCents)}: la suma debe ser exacta.` };
  }
  const payments: PaymentLine[] = [];
  if (cash > 0) payments.push({ method: 'cash', amountCents: cash });
  if (transfer > 0) payments.push({ method: 'transfer', amountCents: transfer });
  if (card > 0) payments.push({ method: 'card', amountCents: card });
  if (fiado > 0) payments.push({ method: 'fiado', amountCents: fiado });
  return { ok: true, payments, changeCents: 0 };
}

export type MixedField = Exclude<keyof CheckoutInputs, 'cashTendered'>;

/** What one part of a mixed payment has to be for the sum to match, or null if the rest is off. */
export function missingFor(
  field: MixedField,
  totalCents: number,
  inputs: CheckoutInputs,
): number | null {
  let rest = totalCents;
  for (const key of ['mixedCash', 'mixedTransfer', 'mixedCard', 'mixedFiado'] as const) {
    if (key === field) continue;
    const cents = parseOptional(inputs[key]);
    if (cents === null) return null;
    rest -= cents;
  }
  return rest > 0 ? rest : null;
}
