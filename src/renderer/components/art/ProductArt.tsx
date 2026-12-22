import React from 'react';
import type { ProductIconId } from '../../../domain/product-icons';
import { PANTRY_ART } from './pantry-art';
import { SEAFOOD_ART } from './seafood-art';

/*
 * Hand-drawn for this shop in the manner of Talavera tiles: a cobalt outline over flat glaze
 * colours, with a few brush dots. Every drawing shares a 64 × 64 grid and the same line weight.
 */
const ART: Record<ProductIconId, React.ReactNode> = { ...SEAFOOD_ART, ...PANTRY_ART };

export function ProductArt({
  icon,
  className = 'h-14 w-14',
}: {
  icon: ProductIconId;
  className?: string | undefined;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`shrink-0 text-cobalt ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ART[icon]}
    </svg>
  );
}
