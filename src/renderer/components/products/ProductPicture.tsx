import React from 'react';
import { knownIcon } from '../../../domain/product-icons';
import { ProductArt } from '../art/ProductArt';
import { useProductPhoto } from './product-photos';

const SIZE = {
  sm: { box: 'h-10 w-10 rounded-lg', art: 'p-1' },
  md: { box: 'h-14 w-14 rounded-xl', art: 'p-1.5' },
  lg: { box: 'h-20 w-20 rounded-2xl', art: 'p-2' },
} as const;

export interface ProductLike {
  id?: string | undefined;
  icon: string | null;
  photoAt?: string | null | undefined;
}

/** The photo of the product; without one, the drawing that was chosen; without either, blank. */
export function ProductPicture({
  product,
  size = 'md',
  className = '',
}: {
  product: ProductLike;
  size?: keyof typeof SIZE | undefined;
  className?: string | undefined;
}): React.JSX.Element {
  const photo = useProductPhoto(product.id, product.photoAt);
  const icon = product.photoAt ? null : knownIcon(product.icon);
  const { box, art } = SIZE[size];
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden bg-hielo ${box} ${photo ? '' : art} ${className}`}
    >
      {photo ? (
        <img src={photo} alt="" draggable={false} className="h-full w-full object-cover" />
      ) : (
        icon && <ProductArt icon={icon} className="h-full w-full" />
      )}
    </span>
  );
}
