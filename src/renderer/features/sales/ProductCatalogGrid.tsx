import React from 'react';
import { Search, Star, X } from 'lucide-react';
import type { CartDto, CategoryDto, PresentationDto, ProductDto } from '../../../application/types';
import { resolveProductIcon } from '../../../domain/product-icons';
import { ProductArt } from '../../components/art/ProductArt';
import { ScaleChip } from '../../components/hardware/ScaleReadout';
import { Button, EmptyState } from '../../components/ui/controls';
import { ScrollStrip } from '../../components/ui/ScrollStrip';
import { ProductTile } from './ProductTile';

export const FAVORITES = 'FAVORITES';
export const EVERYTHING = 'ALL';

interface ProductCatalogGridProps {
  products: ProductDto[];
  categories: CategoryDto[];
  hasFavorites: boolean;
  cart: CartDto;
  selectedCategoryId: string;
  onSelectCategory: (catId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchEnter: () => void;
  onQuickAdd: (product: ProductDto, addMilli: number, presentationId: string | null) => void;
  onOpenProduct: (product: ProductDto, pres: PresentationDto | null) => void;
  onRestock: (productId: string) => void;
  onNewProduct: () => void;
  cashOpen: boolean;
  onOpenCash: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

export function ProductCatalogGrid(props: ProductCatalogGridProps): React.JSX.Element {
  const { products, categories, cart, searchQuery, onSearchChange, selectedCategoryId } = props;
  const searching = searchQuery.trim() !== '';
  const inCart = new Map<string, number>();
  for (const item of cart.items) {
    inCart.set(item.productId, (inCart.get(item.productId) ?? 0) + item.qtyMilli);
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="space-y-3 px-3 pt-3 pb-3 sm:px-5 sm:pt-4">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-ink-faint" />
            <input
              ref={props.searchInputRef}
              type="text"
              aria-label="Buscar producto"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') props.onSearchEnter();
                if (e.key === 'Escape') onSearchChange('');
              }}
              placeholder="Buscar producto o código"
              className="field-control min-h-12 pr-11 pl-11 text-base"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Borrar búsqueda"
                onClick={() => onSearchChange('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-2 text-ink-muted hover:bg-sunk hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <span className="kbd pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 text-ink-faint sm:inline-flex">
                F2
              </span>
            )}
          </div>
          <ScaleChip />
          {!props.cashOpen && (
            <Button variant="secondary" className="min-h-12" onClick={props.onOpenCash}>
              Abrir caja
            </Button>
          )}
        </div>

        <ScrollStrip arrowClass="bg-hielo" className="gap-1.5" role="group" aria-label="Categorías">
          {props.hasFavorites && (
            <CategoryChip
              active={!searching && selectedCategoryId === FAVORITES}
              onClick={() => props.onSelectCategory(FAVORITES)}
              picture={<Star className="h-5 w-5 fill-[#f5ca5c] text-cobalt" />}
            >
              Favoritos
            </CategoryChip>
          )}
          <CategoryChip
            active={!searching && selectedCategoryId === EVERYTHING}
            onClick={() => props.onSelectCategory(EVERYTHING)}
          >
            Todo
          </CategoryChip>
          {categories.map((cat) => (
            <CategoryChip
              key={cat.id}
              active={!searching && selectedCategoryId === cat.id}
              onClick={() => props.onSelectCategory(cat.id)}
              picture={
                <ProductArt icon={resolveProductIcon({ name: cat.name })} className="h-6 w-6" />
              }
            >
              {cat.name}
            </CategoryChip>
          ))}
        </ScrollStrip>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 sm:px-5">
        {products.length === 0 ? (
          <EmptyState
            title={
              searching ? `Nada coincide con "${searchQuery}"` : 'Aquí todavía no hay productos'
            }
            action={<Button onClick={props.onNewProduct}>Registrar un producto</Button>}
          >
            {searching
              ? 'Prueba con menos letras, o regístralo si es nuevo.'
              : 'Regístralo una vez y queda listo para vender.'}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(236px,1fr))] gap-3">
            {products.map((product) => (
              <ProductTile
                key={product.id}
                product={product}
                priceList={cart.priceList}
                inCartMilli={inCart.get(product.id) ?? 0}
                onQuickAdd={props.onQuickAdd}
                onOpen={props.onOpenProduct}
                onRestock={props.onRestock}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function CategoryChip({
  active,
  onClick,
  picture,
  children,
}: {
  active: boolean;
  onClick: () => void;
  picture?: React.ReactNode | undefined;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-bold transition-colors ${
        active
          ? 'border-cobalt bg-surface text-cobalt'
          : 'border-transparent bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
      }`}
    >
      {picture}
      {children}
    </button>
  );
}
