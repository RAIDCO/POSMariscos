import React from 'react';
import type { ProductIconId } from '../../../domain/product-icons';
import { BOTTLE_ART } from './bottle-art';
import { FRIED_ART } from './fried-art';
import { PANTRY_ART } from './pantry-art';
import { SEA_ART } from './sea-art';
import { SEAFOOD_ART } from './seafood-art';
import { SHELF_ART } from './shelf-art';
import { SPICE_ART } from './spice-art';

/*
 * Hand-drawn for this shop one by one: a dark green outline over flat
 * colours, with a few dots. Every drawing shares a 64 × 64 grid and the same line weight.
 */
const ART: Record<ProductIconId, React.ReactNode> = {
  ...SEAFOOD_ART,
  ...SEA_ART,
  ...PANTRY_ART,
  ...FRIED_ART,
  ...BOTTLE_ART,
  ...SPICE_ART,
  ...SHELF_ART,
};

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
      className={`shrink-0 text-pino ${className}`}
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
