import React from 'react';
import type { PresentationDto, ProductDto } from '../../../application/types';
import { formatMxn, formatQty } from '../../../domain/format';
import type { PriceList } from '../../../domain/pricing';
import { ProductPicture } from '../../components/products/ProductPicture';
import {
  needsCount,
  needsPrice,
  prepareLabel,
  stockText,
} from '../../components/products/readiness';

interface ProductTileProps {
  product: ProductDto;
  priceList: PriceList;
  /** How much of it is already in the open account. */
  inCartMilli: number;
  onQuickAdd: (product: ProductDto, addMilli: number, presentationId: string | null) => void;
  onOpen: (product: ProductDto, pres: PresentationDto | null) => void;
  onRestock: (productId: string) => void;
}

/** Tapping the drawing opens the weight; the strip below adds the usual amounts in one tap. */
export function ProductTile({
  product,
  priceList,
  inCartMilli,
  onQuickAdd,
  onOpen,
  onRestock,
}: ProductTileProps): React.JSX.Element {
  const isKg = product.baseUnit === 'kg';
  const price = priceList === 'wholesale' ? product.wholesalePriceCents : product.retailPriceCents;
  const [unpriced, uncounted] = [needsPrice(product), needsCount(product)];
  const pending = unpriced || uncounted;
  const outOfStock = product.stockMilli <= 0 && !uncounted;
  const quick: {
    label: string;
    milli: number;
    presentationId: string | null;
  }[] = isKg
    ? [
        { label: '½ kg', milli: 500, presentationId: null },
        { label: '1 kg', milli: 1000, presentationId: null },
      ]
    : [
        { label: '1 pza', milli: 1000, presentationId: null },
        { label: '5 pzas', milli: 5000, presentationId: null },
      ];
  // The product's own size, unless it says the same as a button that is already there.
  for (const { id, name, qtyMilli } of product.presentations) {
    if (qtyMilli === null || quick.length > 2 || quick.some((q) => q.milli === qtyMilli)) continue;
    quick.push({ label: shortName(name), milli: qtyMilli, presentationId: id });
  }

  return (
    <article
      className={`lazy-tile flex flex-col overflow-hidden rounded-2xl border bg-surface transition-colors ${
        inCartMilli > 0 ? 'border-pino' : 'border-line hover:border-line-strong'
      }`}
    >
      <button
        type="button"
        disabled={outOfStock}
        onClick={() => onOpen(product, null)}
        title={pending ? 'Alistar para vender' : isKg ? 'Pesar' : 'Elegir cantidad'}
        className="relative flex flex-1 items-start gap-3 p-3 text-left transition-colors enabled:active:bg-pino-wash disabled:cursor-default"
      >
        <ProductPicture
          product={product}
          size="lg"
          className={outOfStock ? 'opacity-45 grayscale' : ''}
        />
        <span className="flex min-w-0 flex-1 flex-col self-stretch">
          <span
            className={`line-clamp-2 text-[15px] leading-snug font-bold ${outOfStock ? 'text-ink-muted' : 'text-ink'}`}
          >
            {product.name}
          </span>
          <span className="mt-auto pt-1 whitespace-nowrap">
            {unpriced ? (
              <span className="text-base font-bold text-ink-muted">Sin precio</span>
            ) : (
              <>
                <span
                  className={`numerals text-[34px] font-extrabold ${outOfStock ? 'text-ink-faint' : priceList === 'wholesale' ? 'text-azul' : 'text-pino'}`}
                >
                  {formatMxn(price)}
                </span>
                <span className="ml-1 text-sm font-bold text-ink-muted">{isKg ? 'kg' : 'pza'}</span>
              </>
            )}
          </span>
          <span className="mt-1 truncate text-[13px] text-ink-muted">
            {product.stockMilli > 0 ? `Hay ${stockText(product)}` : stockText(product)}
            {product.fridgeName && `, ${product.fridgeName}`}
          </span>
        </span>
        {inCartMilli > 0 && (
          <span
            key={inCartMilli}
            className="pop numerals absolute top-2 left-2 rounded-full bg-pino px-2 py-1 text-[15px] font-bold text-white"
          >
            {formatQty(inCartMilli, product.baseUnit)}
          </span>
        )}
      </button>

      <div className="flex border-t border-line bg-hielo">
        {pending ? (
          <QuickButton onClick={() => onOpen(product, null)}>{prepareLabel(product)}</QuickButton>
        ) : outOfStock ? (
          <QuickButton onClick={() => onRestock(product.id)}>Registrar compra</QuickButton>
        ) : (
          quick.map((q) => (
            <QuickButton
              key={q.label}
              title={`Agregar ${q.label} de ${product.name}`}
              onClick={() => onQuickAdd(product, q.milli, q.presentationId)}
            >
              {q.label}
            </QuickButton>
          ))
        )}
      </div>
    </article>
  );
}

function QuickButton({
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
  return (
    <button
      type="button"
      className="min-h-[48px] min-w-0 flex-1 border-l border-line px-1.5 text-[13px] leading-tight font-bold text-balance text-ink transition-colors first:border-l-0 hover:bg-pino-wash hover:text-pino active:bg-pino active:text-white"
      {...rest}
    >
      {children}
    </button>
  );
}

/** "Caja Maqueta (12 kg)" becomes "Caja Maqueta", so it fits on the button. */
function shortName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name;
}
