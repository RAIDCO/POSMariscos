import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { CategoryDto, ProductDto, WorkerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import type { Notify } from '../../components/layout/navigation-types';
import { PageBar } from '../../components/layout/PageBar';
import { searchProducts } from '../../components/products/product-search';
import { ProductPicture } from '../../components/products/ProductPicture';
import { isSoldOut, needsPrice, stockText } from '../../components/products/readiness';
import { Button, Panel, SegmentedControl } from '../../components/ui/controls';
import { findByBarcode } from '../sales/barcode-lookup';
import { ProductForm } from './ProductForm';
import { type StockMode, StockModal } from './StockModal';

/** Something the rest of the program asks this page to do: a scanned code, or a new product. */
export interface ProductsRequest {
  barcode: string;
  nonce: number;
}

type View = 'all' | 'sold_out' | 'unpriced';

const EMPTY_VIEW: Record<View, string> = {
  all: 'Todavía no hay productos.',
  sold_out: 'No se ha acabado nada.',
  unpriced: 'Todos los productos ya tienen precio.',
};

export function ProductsPage({
  request,
  products,
  categories,
  workers,
  onRefresh,
  onNotify,
}: {
  request: ProductsRequest | null;
  products: ProductDto[];
  categories: CategoryDto[];
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>('all');
  /** The product in the form; 'new' for one that does not exist yet. */
  const [editing, setEditing] = useState<string | null>(null);
  const [scanned, setScanned] = useState('');
  const [stock, setStock] = useState<{ productId: string; mode: StockMode } | null>(null);

  const openForm = (productId: string | null, barcode = '') => {
    setScanned(barcode);
    setEditing(productId ?? 'new');
  };

  const handled = useRef<number | null>(null);
  useEffect(() => {
    if (!request || handled.current === request.nonce) return;
    handled.current = request.nonce;
    const { barcode } = request;
    // With the form open the code is for that product; with a stock question, for nobody.
    if (editing) setScanned(barcode);
    else if (stock) onNotify('Guarda o cierra esto antes de pasar otro código.', 'error');
    else if (barcode && findByBarcode(products, barcode)) {
      setView('all');
      setQuery(barcode);
    } else {
      openForm(null, barcode);
      if (barcode) onNotify('Ese código es nuevo. Registra el producto.');
    }
  }, [request, editing, stock, products, onNotify]);

  const soldOut = products.filter(isSoldOut);
  const unpriced = products.filter(needsPrice);
  const shown = searchProducts({ all: products, sold_out: soldOut, unpriced }[view], query);
  const workerId = workers[0]?.id ?? '';
  const stockProduct = products.find((p) => p.id === stock?.productId);
  const shared = { workerId, onRefresh, onNotify };

  return (
    <div className="flex h-full flex-col">
      <PageBar title="Productos">
        <Button variant="primary" onClick={() => openForm(null)}>
          <Plus className="h-5 w-5" />
          Nuevo producto
        </Button>
      </PageBar>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              aria-label="Buscar producto"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto o código"
              className="field-control min-h-12 max-w-sm text-base"
            />
            <SegmentedControl<View>
              label="Qué productos ver"
              value={view}
              onChange={setView}
              options={[
                { value: 'all', label: 'Todos' },
                { value: 'sold_out', label: `Se acabó (${soldOut.length})` },
                { value: 'unpriced', label: `Sin precio (${unpriced.length})` },
              ]}
            />
          </div>

          <Panel className="mt-4 overflow-hidden">
            <ul>
              {shown.map((p) => (
                <ProductRow
                  key={p.id}
                  product={p}
                  onEdit={() => openForm(p.id)}
                  onStock={(mode) => setStock({ productId: p.id, mode })}
                />
              ))}
            </ul>
            {shown.length === 0 && (
              <p className="px-5 py-10 text-center text-ink-muted">
                {query ? `Nada coincide con "${query}".` : EMPTY_VIEW[view]}
              </p>
            )}
          </Panel>
        </div>
      </div>

      {editing && (
        <ProductForm
          key={editing}
          product={products.find((p) => p.id === editing) ?? null}
          categories={categories}
          scannedBarcode={scanned}
          onClose={() => setEditing(null)}
          {...shared}
        />
      )}
      {stock && stockProduct && (
        <StockModal
          product={stockProduct}
          mode={stock.mode}
          onClose={() => setStock(null)}
          {...shared}
        />
      )}
    </div>
  );
}

function ProductRow({
  product,
  onEdit,
  onStock,
}: {
  product: ProductDto;
  onEdit: () => void;
  onStock: (mode: StockMode) => void;
}): React.JSX.Element {
  const wholesale = product.wholesalePriceCents !== product.retailPriceCents;
  return (
    <li className="lazy-row flex flex-wrap items-center border-b border-line last:border-b-0 hover:bg-hielo/60">
      <button
        type="button"
        onClick={onEdit}
        title="Cambiar precio, foto y demás"
        className="flex min-w-0 flex-1 basis-80 items-center gap-3 py-2.5 pr-3 pl-3 text-left sm:pl-4"
      >
        <ProductPicture product={product} size="sm" />
        <span className="min-w-0 flex-1 font-bold text-ink">{product.name}</span>
        <span className="w-32 shrink-0 text-right">
          {needsPrice(product) ? (
            <span className="text-sm font-bold text-mango">Sin precio</span>
          ) : (
            <span className="numerals block text-2xl font-bold text-pino">
              {formatMxn(product.retailPriceCents)}
            </span>
          )}
          {wholesale && (
            <span className="block text-[13px] font-bold text-azul tabular-nums">
              mayoreo {formatMxn(product.wholesalePriceCents)}
            </span>
          )}
        </span>
      </button>
      <div className="ml-auto flex items-center gap-2 py-2 pr-3 pl-3 sm:pr-4">
        <Button
          variant="ghost"
          aria-label={`Quitar de ${product.name}`}
          disabled={product.stockMilli <= 0}
          onClick={() => onStock('remove')}
        >
          <Minus className="h-4 w-4" />
          Quitar
        </Button>
        <span
          className={`w-24 text-center font-bold tabular-nums ${
            isSoldOut(product) ? 'text-chile' : product.stockMilli > 0 ? 'text-ink' : 'text-ink-faint'
          }`}
        >
          {stockText(product)}
        </span>
        <Button aria-label={`Agregar ${product.name}`} onClick={() => onStock('add')}>
          <Plus className="h-4 w-4" />
          Agregar
        </Button>
      </div>
    </li>
  );
}
