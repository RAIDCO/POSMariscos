import type { CartItemDto } from '../../../application/types';
import { type BaseUnit, formatQty } from '../../../domain/format';

export interface Shortage {
  productId: string;
  /** What to tell whoever is charging. */
  message: string;
}

/**
 * The first product the account has more of than the store, counting a loose kilo and a bag of the
 * same product together. Better to know it before the customer pays.
 */
export function findShortage(items: readonly CartItemDto[]): Shortage | null {
  const wanted = new Map<string, { name: string; milli: number; there: number; unit: BaseUnit }>();
  for (const item of items) {
    const milli = (wanted.get(item.productId)?.milli ?? 0) + item.qtyMilli;
    const { productName: name, availableStockMilli: there, baseUnit: unit } = item;
    wanted.set(item.productId, { name, milli, there, unit });
  }
  for (const [productId, { name, milli, there, unit }] of wanted) {
    if (milli > there)
      return {
        productId,
        message: `${name}: la cuenta lleva ${formatQty(milli, unit)} y según el programa hay ${formatQty(there, unit)}.`,
      };
  }
  return null;
}
