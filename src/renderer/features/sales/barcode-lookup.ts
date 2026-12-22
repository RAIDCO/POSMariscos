import type { PresentationDto, ProductDto } from '../../../application/types';
import { MILLI_PER_UNIT } from '../../../domain/money';

export interface BarcodeMatch {
  product: ProductDto;
  presentation: PresentationDto | null;
}

/** Finds a product by its own barcode or by the barcode of one of its presentations (box, bag). */
export function findByBarcode(
  products: readonly ProductDto[],
  rawCode: string,
): BarcodeMatch | null {
  const code = rawCode.trim();
  if (!code) return null;
  for (const product of products) {
    if (product.barcode === code) return { product, presentation: null };
    const presentation = product.presentations.find((pr) => pr.barcode === code);
    if (presentation) return { product, presentation };
  }
  return null;
}

export type ScanAction =
  | { kind: 'add'; presentationId: string | null; addMilli: number }
  | { kind: 'weigh'; presentation: PresentationDto | null };

/**
 * What a scan at the counter should do:
 * - fixed-quantity presentation (Bolsa 2 kg): add that quantity;
 * - product sold by the piece: add one piece;
 * - product sold by the kilo (or a variable-weight box): it must be weighed first.
 */
export function resolveScanAction(match: BarcodeMatch): ScanAction {
  const { product, presentation } = match;
  if (presentation) {
    return presentation.qtyMilli !== null
      ? { kind: 'add', presentationId: presentation.id, addMilli: presentation.qtyMilli }
      : { kind: 'weigh', presentation };
  }
  if (product.baseUnit === 'kg') return { kind: 'weigh', presentation: null };
  return { kind: 'add', presentationId: null, addMilli: MILLI_PER_UNIT };
}
