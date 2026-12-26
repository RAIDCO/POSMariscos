import type { ProductDto, UpsertProductInput } from '../../../application/types';
import { type BaseUnit, parsePesosToCents, parseQtyToMilli } from '../../../domain/format';
import { MILLI_PER_UNIT, type Milli } from '../../../domain/money';
import { needsCount } from '../../components/products/readiness';

/** What is typed in the product form. Only the name is required. */
export interface ProductDraft {
  name: string;
  baseUnit: BaseUnit;
  retail: string;
  wholesale: string;
  /** How much there is right now. */
  stock: string;
  icon: string | null;
  /** undefined leaves the saved photo alone; null takes it away. */
  photo?: string | null | undefined;
  categoryId: string;
  barcode: string;
  favorite: boolean;
}

const pesos = (cents: number) => (cents / 100).toFixed(2).replace(/\.00$/, '');

const stockAsText = (product: ProductDto): string =>
  needsCount(product) ? '' : String(product.stockMilli / MILLI_PER_UNIT);

export function draftFromProduct(product: ProductDto | null, barcode: string): ProductDraft {
  if (!product) {
    return {
      name: '',
      baseUnit: 'kg',
      retail: '',
      wholesale: '',
      stock: '',
      icon: null,
      categoryId: '',
      barcode,
      favorite: true,
    };
  }
  return {
    name: product.name,
    baseUnit: product.baseUnit,
    retail: product.retailPriceCents === 0 ? '' : pesos(product.retailPriceCents),
    wholesale:
      product.wholesalePriceCents === product.retailPriceCents
        ? ''
        : pesos(product.wholesalePriceCents),
    stock: stockAsText(product),
    icon: product.icon,
    categoryId: product.categoryId ?? '',
    barcode: barcode || (product.barcode ?? ''),
    favorite: product.fastKey,
  };
}

const money = (text: string) => parsePesosToCents(text.replace(/[$,\s]/g, ''));

/** An amount of product, zero included, or null when it is not one. */
export function readStock(text: string): Milli | null {
  if (/^0+(\.0*)?$/.test(text.trim())) return 0;
  try {
    return parseQtyToMilli(text);
  } catch {
    return null;
  }
}

/**
 * Throws the parser's error when an amount is not a number. The stock travels only if somebody
 * changed it: saving a new name must not turn into a correction of the inventory.
 */
export function draftToInput(
  draft: ProductDraft,
  product: ProductDto | null,
  workerId: string,
): UpsertProductInput {
  // Without a price it can still be saved: the price is asked the first time it is sold.
  const retailPriceCents = draft.retail.trim() ? money(draft.retail) : 0;
  const stock = draft.stock.trim();
  const counted = stock !== '' && stock !== (product ? stockAsText(product) : '');
  return {
    ...(product ? { id: product.id } : {}),
    name: draft.name.trim(),
    baseUnit: draft.baseUnit,
    retailPriceCents,
    wholesalePriceCents: draft.wholesale.trim() ? money(draft.wholesale) : retailPriceCents,
    ...(counted ? { countedMilli: readStock(stock) ?? parseQtyToMilli(stock) } : {}),
    icon: draft.icon,
    ...(draft.photo !== undefined ? { photo: draft.photo } : {}),
    categoryId: draft.categoryId || null,
    barcode: draft.barcode.trim() || null,
    fastKey: draft.favorite,
    workerId,
  };
}
