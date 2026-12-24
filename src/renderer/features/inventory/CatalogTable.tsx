import React, { useState } from 'react';
import type { ProductDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { searchProducts } from '../../components/products/product-search';
import { ProductPicture } from '../../components/products/ProductPicture';
import { needsPrice, stockText } from '../../components/products/readiness';
import { Button, EmptyState, Panel, SegmentedControl } from '../../components/ui/controls';
import { formatDate } from '../../format-time';

type View = 'all' | 'low' | 'unpriced';

export function CatalogTable({
  products,
  onOpenProduct,
  onNewProduct,
}: {
  products: ProductDto[];
  onOpenProduct: (productId: string) => void;
  onNewProduct: () => void;
}): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>('all');
  const low = products.filter((p) => p.isLowStockAlert);
  const unpriced = products.filter(needsPrice);
  const shown = searchProducts({ all: products, low, unpriced }[view], query);

  if (products.length === 0) {
    return (
      <EmptyState
        title="Todavía no hay productos"
        action={
          <Button variant="primary" onClick={onNewProduct}>
            Registrar el primero
          </Button>
        }
      >
        Con el nombre y el precio basta. Lo demás se puede agregar después.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          aria-label="Buscar producto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre, refri o código"
          className="field-control max-w-sm"
        />
        <SegmentedControl<View>
          label="Qué productos ver"
          value={view}
          onChange={setView}
          options={[
            { value: 'all', label: 'Todos' },
            { value: 'low', label: `Por surtir (${low.length})` },
            ...(unpriced.length > 0 || view === 'unpriced'
              ? [{ value: 'unpriced' as const, label: `Sin precio (${unpriced.length})` }]
              : []),
          ]}
        />
      </div>

      <Panel className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Producto</th>
              <th className="num">Hay</th>
              <th>Refri</th>
              <th className="num">Menudeo</th>
              <th className="num">Mayoreo</th>
              <th>Última entrada</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} onClick={() => onOpenProduct(p.id)} className="cursor-pointer">
                <td>
                  <button type="button" className="flex items-center gap-3 text-left">
                    <ProductPicture product={p} size="sm" />
                    <span>
                      <span className="block font-bold text-ink">{p.name}</span>
                      <span className="block text-[13px] text-ink-muted">
                        {p.categoryName ?? 'Sin categoría'}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="num font-bold">
                  <span className={p.isLowStockAlert ? 'text-mango' : ''}>{stockText(p)}</span>
                </td>
                <td className="whitespace-nowrap text-ink-muted">{p.fridgeName ?? ''}</td>
                <td className="num numerals text-xl font-bold text-pino">
                  {needsPrice(p) ? '' : formatMxn(p.retailPriceCents)}
                </td>
                <td className="num numerals text-xl font-bold text-azul">
                  {needsPrice(p) ? '' : formatMxn(p.wholesalePriceCents)}
                </td>
                <td className="whitespace-nowrap text-ink-muted">
                  {p.lastEntryAt ? formatDate(p.lastEntryAt) : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-ink-muted">
            {query
              ? `Nada coincide con "${query}".`
              : view === 'low'
                ? 'No falta nada por surtir.'
                : 'Todos los productos ya tienen precio.'}
          </p>
        )}
      </Panel>
    </div>
  );
}
