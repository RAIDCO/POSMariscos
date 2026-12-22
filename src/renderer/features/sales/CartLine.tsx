import React from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import type { CartItemDto, ProductDto } from '../../../application/types';
import { formatMxn, formatQty } from '../../../domain/format';
import { MILLI_PER_UNIT } from '../../../domain/money';
import { ProductPicture } from '../../components/products/ProductPicture';
import { IconButton } from '../../components/ui/controls';

/** What can be tapped to change it looks the same: the amount and the price. */
const CHANGEABLE =
  'min-h-[44px] rounded-lg border border-line bg-surface px-2.5 font-bold whitespace-nowrap tabular-nums transition-colors hover:border-cobalt hover:text-cobalt';

export function CartLine({
  item,
  product,
  flash,
  onEditQty,
  onSetQty,
  onEditPrice,
  onRemove,
}: {
  item: CartItemDto;
  product: ProductDto | undefined;
  flash: boolean;
  onEditQty: () => void;
  onSetQty: (qtyMilli: number) => void;
  onEditPrice: () => void;
  onRemove: () => void;
}): React.JSX.Element {
  const exceedsStock = item.qtyMilli > item.availableStockMilli;
  const special = item.unitPriceOverrideCents !== null;
  return (
    <li
      className={`flex gap-3 border-b border-line px-4 py-3 ${flash ? 'line-enter' : ''} ${
        exceedsStock ? 'bg-chile-wash' : ''
      }`}
    >
      <ProductPicture product={product ?? { name: item.productName, icon: null }} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 text-[15px] leading-snug font-bold text-ink">
            {item.productName}
            {item.presentationName && (
              <span className="font-normal text-ink-muted">, {item.presentationName}</span>
            )}
          </span>
          <span className="numerals text-[26px] font-bold text-ink">
            {formatMxn(item.lineTotalCents)}
          </span>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-sm">
            {item.baseUnit === 'piece' && (
              <IconButton
                label="Una menos"
                className="bg-sunk"
                disabled={item.qtyMilli <= MILLI_PER_UNIT}
                onClick={() => onSetQty(item.qtyMilli - MILLI_PER_UNIT)}
              >
                <Minus className="h-4 w-4" />
              </IconButton>
            )}
            <button
              type="button"
              onClick={onEditQty}
              title="Cambiar el peso o la cantidad"
              className={`${CHANGEABLE} text-ink`}
            >
              {formatQty(item.qtyMilli, item.baseUnit)}
            </button>
            {item.baseUnit === 'piece' && (
              <IconButton
                label="Una más"
                className="bg-sunk"
                disabled={item.qtyMilli + MILLI_PER_UNIT > item.availableStockMilli}
                onClick={() => onSetQty(item.qtyMilli + MILLI_PER_UNIT)}
              >
                <Plus className="h-4 w-4" />
              </IconButton>
            )}
            <button
              type="button"
              onClick={onEditPrice}
              title="Precio especial (pide PIN)"
              className={`${CHANGEABLE} ${special ? 'text-mango' : 'text-ink-muted'}`}
            >
              <span className="font-normal">a </span>
              {formatMxn(item.effectiveUnitPriceCents)}
            </button>
          </div>
          <IconButton
            label={`Quitar ${item.productName}`}
            tone="danger"
            className="-mr-2"
            onClick={onRemove}
          >
            <Trash2 className="h-5 w-5" />
          </IconButton>
        </div>

        {exceedsStock && (
          <div className="mt-1 text-[13px] font-bold text-chile">
            Solo hay {formatQty(item.availableStockMilli, item.baseUnit)}. Baja la cantidad o
            registra la compra.
          </div>
        )}
      </div>
    </li>
  );
}
