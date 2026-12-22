import React from 'react';
import type { CartDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { LineArt } from '../../components/art/LineArt';

/** On a narrow screen the account hides behind this bar. */
export function MobileCartBar({
  cart,
  onOpen,
}: {
  cart: CartDto;
  onOpen: () => void;
}): React.JSX.Element {
  return (
    <div className="border-t border-line bg-surface px-3 py-2 lg:hidden">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-13 w-full items-center justify-between rounded-xl bg-ink px-4 font-bold text-white"
      >
        <span className="flex items-center gap-2.5">
          <LineArt name="basket" className="h-6 w-6" />
          {cart.workerName}, {cart.items.length}{' '}
          {cart.items.length === 1 ? 'producto' : 'productos'}
        </span>
        <span className="numerals text-[28px]">{formatMxn(cart.totalCents)}</span>
      </button>
    </div>
  );
}
