import React from 'react';
import { Scale, Search, X } from 'lucide-react';
import type { CategoryDto, PresentationDto, ProductDto } from '../../../application/types';
import { formatMxn, formatQty } from '../../../domain/format';
import type { PriceList } from '../../../domain/pricing';

interface ProductCatalogGridProps {
  products: ProductDto[];
  categories: CategoryDto[];
  priceList: PriceList;
  selectedCategoryId: string;
  onSelectCategory: (catId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onQuickAdd: (product: ProductDto, addMilli: number, presentationId: string | null) => void;
  onOpenCustomWeight: (product: ProductDto, pres: PresentationDto | null) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null> | undefined;
}

export function ProductCatalogGrid({
  products,
  categories,
  priceList,
  selectedCategoryId,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onSearchKeyDown,
  onQuickAdd,
  onOpenCustomWeight,
  searchInputRef,
}: ProductCatalogGridProps): React.JSX.Element {
  const searching = searchQuery.trim() !== '';
  const filters = [
    { id: 'FAST', name: 'Más vendidos' },
    { id: 'ALL', name: 'Todo' },
    ...categories,
  ];

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="space-y-3 px-3 pt-4 pb-3 sm:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-ink-faint" />
          <input
            ref={searchInputRef}
            type="text"
            aria-label="Buscar producto"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="Buscar por nombre o código de barras"
            className="field-control min-h-12 pr-24 pl-12 text-base"
          />
          <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-ink-faint">
            {searchQuery ? null : <span className="kbd">F2</span>}
          </span>
          {searchQuery && (
            <button
              type="button"
              aria-label="Borrar búsqueda"
              onClick={() => onSearchChange('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-ink-muted hover:bg-sunk hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="scroll-strip -mx-1 flex gap-1.5 px-1 pb-1" role="group" aria-label="Categorías">
          {filters.map((cat) => {
            const active = !searching && selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onSearchChange('');
                  onSelectCategory(cat.id);
                }}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                  active
                    ? 'bg-ink text-white'
                    : 'bg-surface text-ink-muted ring-1 ring-line hover:text-ink hover:ring-line-strong'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 sm:px-6">
        {products.length === 0 ? (
          <div className="mt-10 text-center">
            <p className="text-base font-bold text-ink">
              {searching ? `Nada coincide con "${searchQuery}"` : 'No hay productos en esta categoría'}
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              Revisa la ortografía o da de alta el producto en Inventario.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-3">
            {products.map((product) => (
              <PriceTag
                key={product.id}
                product={product}
                priceList={priceList}
                onQuickAdd={onQuickAdd}
                onOpenCustomWeight={onOpenCustomWeight}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PriceTag({
  product,
  priceList,
  onQuickAdd,
  onOpenCustomWeight,
}: {
  product: ProductDto;
  priceList: PriceList;
  onQuickAdd: (product: ProductDto, addMilli: number, presentationId: string | null) => void;
  onOpenCustomWeight: (product: ProductDto, pres: PresentationDto | null) => void;
}): React.JSX.Element {
  const isKg = product.baseUnit === 'kg';
  const price = priceList === 'wholesale' ? product.wholesalePriceCents : product.retailPriceCents;
  const outOfStock = product.stockMilli <= 0;
  // One box/bag shortcut keeps every tag on a single chip row; the rest live in the weigh dialog.
  const fixedPres = product.presentations.find((pr) => pr.qtyMilli !== null) ?? null;
  const quick = isKg
    ? [
        { label: '+½ kg', milli: 500 },
        { label: '+1 kg', milli: 1000 },
      ]
    : [
        { label: '+1', milli: 1000 },
        { label: '+5', milli: 5000 },
      ];

  return (
    <article
      className={`flex flex-col overflow-hidden rounded-[14px] border bg-surface transition-colors ${
        outOfStock ? 'border-line opacity-55' : 'border-line hover:border-cobalt/50'
      }`}
    >
      <button
        type="button"
        disabled={outOfStock}
        onClick={() => onOpenCustomWeight(product, null)}
        className="group flex flex-1 flex-col px-4 pt-3.5 pb-3 text-left disabled:cursor-not-allowed"
      >
        <span className="flex w-full items-start justify-between gap-2">
          <span className="text-[15px] leading-snug font-bold text-ink">{product.name}</span>
          {product.isAgingAlert && product.daysInFridge !== null && (
            <span
              title={`Lleva ${product.daysInFridge} días en el refri (máximo ${product.maxDaysInStock ?? '?'})`}
              className="shrink-0 rounded-full bg-mango-wash px-2 py-0.5 text-xs font-bold text-mango"
            >
              {product.daysInFridge} días
            </span>
          )}
        </span>

        <span className="mt-auto flex items-baseline gap-1 pt-3">
          <span className="numerals text-[40px] font-extrabold text-cobalt">{formatMxn(price)}</span>
          <span className="text-sm font-bold text-ink-muted">/{isKg ? 'kg' : 'pza'}</span>
        </span>

        <span className="mt-1.5 flex w-full items-center justify-between text-[13px]">
          <span
            className={`font-bold ${
              outOfStock ? 'text-chile' : product.isLowStockAlert ? 'text-mango' : 'text-ink-muted'
            }`}
          >
            {outOfStock ? 'Sin existencia' : `Hay ${formatQty(product.stockMilli, product.baseUnit)}`}
          </span>
          {!outOfStock && (
            <span className="flex items-center gap-1 font-bold text-cobalt opacity-70 group-hover:opacity-100">
              <Scale className="h-3.5 w-3.5" />
              {isKg ? 'Pesar' : 'Cantidad'}
            </span>
          )}
        </span>
      </button>

      <div className="flex gap-1.5 border-t border-line bg-hielo/60 px-2.5 py-2">
        {quick.map((q) => (
          <QuickChip key={q.label} disabled={outOfStock} onClick={() => onQuickAdd(product, q.milli, null)}>
            {q.label}
          </QuickChip>
        ))}
        {fixedPres && (
          <QuickChip
            disabled={outOfStock}
            title={`Agregar ${fixedPres.name}`}
            onClick={() => onQuickAdd(product, fixedPres.qtyMilli ?? 0, fixedPres.id)}
          >
            {shortPresentationName(fixedPres.name)}
          </QuickChip>
        )}
      </div>
    </article>
  );
}

function QuickChip({
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
  return (
    <button
      type="button"
      className="min-h-9 rounded-lg bg-surface px-2.5 text-[13px] font-bold whitespace-nowrap text-ink ring-1 ring-line transition-colors hover:bg-cobalt hover:text-white hover:ring-cobalt disabled:pointer-events-none"
      {...rest}
    >
      {children}
    </button>
  );
}

/** "Caja Maqueta (Peso variable)" -> "Caja Maqueta"; keeps chips on one line. */
function shortPresentationName(name: string): string {
  return name.replace(/\s*\((?:peso variable|[\d.,]+\s*(?:g|kg|pzas?|piezas))\)\s*$/i, '').trim();
}
