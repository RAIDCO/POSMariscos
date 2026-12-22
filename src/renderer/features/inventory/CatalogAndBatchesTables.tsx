import React, { useState } from 'react';
import type { BatchDto, ProductDto } from '../../../application/types';
import { formatMxn, formatQty } from '../../../domain/format';
import { Badge } from '../../components/ui/Badge';
import { Button, Panel, SegmentedControl } from '../../components/ui/controls';
import { formatCalendarDate, formatDate } from '../../format-time';

interface CatalogAndBatchesTablesProps {
  products: ProductDto[];
  batches: BatchDto[];
  onQuickRestock?: ((productId: string) => void) | undefined;
  onEditProduct?: ((product: ProductDto) => void) | undefined;
}

export function CatalogAndBatchesTables({
  products,
  batches,
  onQuickRestock,
  onEditProduct,
}: CatalogAndBatchesTablesProps): React.JSX.Element {
  const [tableView, setTableView] = useState<'products' | 'batches'>('products');
  const [filter, setFilter] = useState('');
  const q = filter.trim().toLowerCase();
  const shownProducts = q
    ? products.filter((p) => p.name.toLowerCase().includes(q) || (p.barcode ?? '').includes(q))
    : products;
  const shownBatches = q ? batches.filter((b) => b.productName.toLowerCase().includes(q)) : batches;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<'products' | 'batches'>
          label="Vista"
          value={tableView}
          onChange={setTableView}
          options={[
            { value: 'products', label: `Productos (${products.length})` },
            { value: 'batches', label: `Lotes en refri (${batches.length})` },
          ]}
        />
        <input
          type="search"
          aria-label="Filtrar"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filtrar por nombre"
          className="field-control max-w-xs"
        />
      </div>

      {tableView === 'products' ? (
        <Panel className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="num">Existencia</th>
                <th className="num">Menudeo</th>
                <th className="num">Mayoreo</th>
                <th>Presentaciones</th>
                <th>Frescura</th>
                {(onQuickRestock || onEditProduct) && <th aria-label="Acciones" />}
              </tr>
            </thead>
            <tbody>
              {shownProducts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="font-bold text-ink">{p.name}</div>
                    <div className="text-[13px] text-ink-muted">
                      {p.categoryName ?? 'Sin categoría'}
                      {p.barcode ? `, código ${p.barcode}` : ''}
                    </div>
                  </td>
                  <td className="num">
                    <span className={`font-bold ${p.isLowStockAlert ? 'text-chile' : 'text-ink'}`}>
                      {formatQty(p.stockMilli, p.baseUnit)}
                    </span>
                  </td>
                  <td className="num numerals text-xl font-bold text-cobalt">{formatMxn(p.retailPriceCents)}</td>
                  <td className="num numerals text-xl font-bold text-ink">{formatMxn(p.wholesalePriceCents)}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {p.presentations.map((pr) => (
                        <Badge key={pr.id}>{pr.name}</Badge>
                      ))}
                    </div>
                  </td>
                  <td className="whitespace-nowrap text-ink-muted">
                    {p.daysInFridge !== null && (
                      <span className={p.isAgingAlert ? 'font-bold text-mango' : ''}>{p.daysInFridge} días</span>
                    )}
                    {p.nearestExpiryAt && (
                      <div className="text-[13px]">Caduca {formatCalendarDate(p.nearestExpiryAt)}</div>
                    )}
                  </td>
                  {(onQuickRestock || onEditProduct) && (
                    <td className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {onEditProduct && (
                          <Button size="sm" variant="ghost" onClick={() => onEditProduct(p)}>
                            Editar
                          </Button>
                        )}
                        {onQuickRestock && (
                          <Button size="sm" variant="secondary" onClick={() => onQuickRestock(p.id)}>
                            Registrar compra
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      ) : (
        <Panel className="overflow-x-auto">
          <p className="border-b border-line px-4 py-3 text-sm text-ink-muted">
            Al vender, se descuenta primero del lote más antiguo.
          </p>
          <table className="data-table">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Entró</th>
                <th className="num">Llegaron</th>
                <th className="num">Quedan</th>
                <th className="num">Días</th>
                <th>Caducidad</th>
              </tr>
            </thead>
            <tbody>
              {shownBatches.map((b) => {
                const pct = Math.round((b.remainingQtyMilli / b.initialQtyMilli) * 100);
                return (
                  <tr key={b.id}>
                    <td className="font-bold text-ink">{b.productName}</td>
                    <td className="whitespace-nowrap text-ink-muted">{formatDate(b.receivedAt)}</td>
                    <td className="num text-ink-muted">{formatQty(b.initialQtyMilli, b.baseUnit)}</td>
                    <td className="num">
                      <span className="font-bold text-ink">{formatQty(b.remainingQtyMilli, b.baseUnit)}</span>
                      <span className="ml-1.5 text-[13px] text-ink-faint">{pct}%</span>
                    </td>
                    <td className="num">
                      <Badge tone={b.isAging ? 'warning' : 'neutral'}>{b.daysInStock}</Badge>
                    </td>
                    <td className="text-ink-muted">{b.expiresAt ? formatCalendarDate(b.expiresAt) : 'Sin fecha'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
