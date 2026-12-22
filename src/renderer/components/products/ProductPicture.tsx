import React from 'react';
import type { ProductDto } from '../../../application/types';
import { resolveProductIcon } from '../../../domain/product-icons';
import { ProductArt } from '../art/ProductArt';

const SIZE = {
  sm: 'h-10 w-10 rounded-lg p-1',
  md: 'h-14 w-14 rounded-xl p-1.5',
  lg: 'h-20 w-20 rounded-2xl p-2',
} as const;

export type ProductLike = Pick<ProductDto, 'name' | 'icon'> & {
  categoryName?: string | null | undefined;
};

/** The product's drawing on its little tile of ice. */
export function ProductPicture({
  product,
  size = 'md',
  className = '',
}: {
  product: ProductLike;
  size?: keyof typeof SIZE | undefined;
  className?: string | undefined;
}): React.JSX.Element {
  return (
    <span className={`grid shrink-0 place-items-center bg-hielo ${SIZE[size]} ${className}`}>
      <ProductArt icon={resolveProductIcon(product)} className="h-full w-full" />
    </span>
  );
}
