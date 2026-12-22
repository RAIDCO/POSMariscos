import { assertInt, lineTotal, type Cents, type Milli } from './money';

export type PriceList = 'retail' | 'wholesale';
export type PaymentMethod = 'cash' | 'transfer' | 'card' | 'fiado';

export interface ProductPrices {
  retailPriceCents: Cents;
  wholesalePriceCents: Cents;
}

export interface CartLine {
  qtyMilli: Milli;
  prices: ProductPrices;
  /** Manager-approved override (PIN-gated upstream). */
  unitPriceOverrideCents?: Cents;
}

export interface PricedLine {
  qtyMilli: Milli;
  unitPriceCents: Cents;
  lineTotalCents: Cents;
}

/** The one function that decides a unit price. The UI never recomputes it. */
export function unitPrice(line: CartLine, list: PriceList): Cents {
  if (line.unitPriceOverrideCents !== undefined) return line.unitPriceOverrideCents;
  return list === 'wholesale' ? line.prices.wholesalePriceCents : line.prices.retailPriceCents;
}

export function priceCart(
  lines: readonly CartLine[],
  list: PriceList,
): { lines: PricedLine[]; totalCents: Cents } {
  const priced = lines.map((l) => {
    const unitPriceCents = unitPrice(l, list);
    return {
      qtyMilli: l.qtyMilli,
      unitPriceCents,
      lineTotalCents: lineTotal(l.qtyMilli, unitPriceCents),
    };
  });
  return { lines: priced, totalCents: priced.reduce((s, l) => s + l.lineTotalCents, 0) };
}

export interface PaymentLine {
  method: PaymentMethod;
  amountCents: Cents;
}

/** INV-03: payments (fiado counts as a payment line) must equal the total. */
export function paymentsCoverTotal(payments: readonly PaymentLine[], totalCents: Cents): boolean {
  let sum = 0;
  for (const p of payments) {
    assertInt(p.amountCents, 'amountCents');
    if (p.amountCents <= 0) return false;
    sum += p.amountCents;
  }
  return sum === totalCents;
}

