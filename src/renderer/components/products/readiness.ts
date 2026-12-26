import type { ProductDto } from '../../../application/types';
import { formatQty } from '../../../domain/format';

/** A product of the list that nobody has priced yet. */
export const needsPrice = (p: Pick<ProductDto, 'retailPriceCents'>): boolean =>
  p.retailPriceCents === 0;

/** Nothing has ever come in, which is not the same as having sold it all. */
export const needsCount = (p: Pick<ProductDto, 'lastEntryAt'>): boolean => p.lastEntryAt === null;

/** There was some and it is gone. */
export const isSoldOut = (p: ProductDto): boolean => p.stockMilli <= 0 && !needsCount(p);

export const isReadyToSell = (p: ProductDto): boolean => !needsPrice(p) && !needsCount(p);

export function stockText(p: ProductDto): string {
  if (p.stockMilli > 0) return formatQty(p.stockMilli, p.baseUnit);
  return needsCount(p) ? 'Sin contar' : 'Se acabó';
}

/** "Hay 3 kg", or why there is none. */
export const stockLine = (p: ProductDto): string =>
  p.stockMilli > 0 ? `Hay ${stockText(p)}` : stockText(p);

/** The button that asks for whatever is missing. */
export function prepareLabel(p: ProductDto): string {
  if (!needsPrice(p)) return 'Decir cuánto hay';
  return needsCount(p) ? 'Poner precio y cuánto hay' : 'Poner precio';
}
