import type { ProductDto } from '../../../application/types';

/** Lower case and without accents, so "camaron" finds "Camarón". */
export const plainText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export function searchProducts(products: ProductDto[], query: string): ProductDto[] {
  const words = plainText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return products;
  return products.filter((p) => {
    const text = plainText(
      [
        p.name,
        p.categoryName ?? '',
        p.fridgeName ?? '',
        p.barcode ?? '',
        ...p.presentations.map((x) => x.barcode ?? ''),
      ].join(' '),
    );
    return words.every((w) => text.includes(w));
  });
}
