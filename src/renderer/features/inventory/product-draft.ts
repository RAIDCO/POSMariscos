import type { ProductDto, UpsertProductInput } from '../../../application/types';
import { type BaseUnit, parsePesosToCents, parseQtyToMilli } from '../../../domain/format';
import { MILLI_PER_UNIT } from '../../../domain/money';

export interface DraftPresentation {
  id?: string | undefined;
  name: string;
  qty: string;
  /** Weighed every time, like a box of octopus. */
  isVariable: boolean;
  barcode: string;
}

/** What is typed in the product form. Only name and retail price are required. */
export interface ProductDraft {
  name: string;
  baseUnit: BaseUnit;
  retail: string;
  wholesale: string;
  fridgeId: string | null;
  icon: string | null;
  categoryId: string;
  barcode: string;
  minStock: string;
  favorite: boolean;
  presentations: DraftPresentation[];
}

const pesos = (cents: number) => (cents / 100).toFixed(2);

export function draftFromProduct(product: ProductDto | null, barcode: string): ProductDraft {
  if (!product) {
    return {
      name: '',
      baseUnit: 'kg',
      retail: '',
      wholesale: '',
      fridgeId: null,
      icon: null,
      categoryId: '',
      barcode,
      minStock: '',
      favorite: true,
      presentations: [],
    };
  }
  return {
    name: product.name,
    baseUnit: product.baseUnit,
    retail: pesos(product.retailPriceCents),
    wholesale:
      product.wholesalePriceCents === product.retailPriceCents
        ? ''
        : pesos(product.wholesalePriceCents),
    fridgeId: product.fridgeId,
    icon: product.icon,
    categoryId: product.categoryId ?? '',
    barcode: barcode || (product.barcode ?? ''),
    minStock: product.minStockMilli > 0 ? String(product.minStockMilli / MILLI_PER_UNIT) : '',
    favorite: product.fastKey,
    presentations: product.presentations.map((pr) => ({
      id: pr.id,
      name: pr.name,
      qty: pr.qtyMilli !== null ? String(pr.qtyMilli / MILLI_PER_UNIT) : '',
      isVariable: pr.qtyMilli === null,
      barcode: pr.barcode ?? '',
    })),
  };
}

const money = (text: string) => parsePesosToCents(text.replace(/[$,\s]/g, ''));

/** Throws the parser's error when an amount is not a number. */
export function draftToInput(draft: ProductDraft, id: string | undefined): UpsertProductInput {
  const retailPriceCents = money(draft.retail);
  return {
    ...(id ? { id } : {}),
    name: draft.name.trim(),
    baseUnit: draft.baseUnit,
    retailPriceCents,
    wholesalePriceCents: draft.wholesale.trim() ? money(draft.wholesale) : retailPriceCents,
    fridgeId: draft.fridgeId,
    icon: draft.icon,
    categoryId: draft.categoryId || null,
    barcode: draft.barcode.trim() || null,
    minStockMilli: draft.minStock.trim() ? parseQtyToMilli(draft.minStock) : 0,
    fastKey: draft.favorite,
    presentations: draft.presentations
      .filter((pr) => pr.name.trim() !== '')
      .map((pr) => ({
        ...(pr.id ? { id: pr.id } : {}),
        name: pr.name.trim(),
        qtyMilli: pr.isVariable ? null : parseQtyToMilli(pr.qty),
        barcode: pr.barcode.trim() || null,
      })),
  };
}

/** Changing the price of a product that already exists needs the manager. */
export function changesPrice(draft: ProductDraft, product: ProductDto | null): boolean {
  if (!product) return false;
  try {
    const input = draftToInput({ ...draft, presentations: [], minStock: '' }, product.id);
    return (
      input.retailPriceCents !== product.retailPriceCents ||
      input.wholesalePriceCents !== product.wholesalePriceCents
    );
  } catch {
    return false;
  }
}
