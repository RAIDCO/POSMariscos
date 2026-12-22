import React from 'react';
import type { ProductDto } from '../../../application/types';
import { formatQty } from '../../../domain/format';
import { Button, Panel, PanelTitle } from '../../components/ui/controls';

interface FridgeAlertsSectionProps {
  lowStockProducts: ProductDto[];
  agingProducts: ProductDto[];
  onQuickRestock: (productId: string) => void;
  onAdjust: (productId: string) => void;
}

export function FridgeAlertsSection({
  lowStockProducts,
  agingProducts,
  onQuickRestock,
  onAdjust,
}: FridgeAlertsSectionProps): React.JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Panel>
        <PanelTitle className="border-b border-line px-5 py-4">
          Por surtir
          <span className="ml-2 font-normal text-ink-muted">
            {lowStockProducts.length === 0
              ? 'nada por ahora'
              : `${lowStockProducts.length} ${lowStockProducts.length === 1 ? 'producto' : 'productos'} bajo el mínimo`}
          </span>
        </PanelTitle>
        {lowStockProducts.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-muted">Todo está arriba de su existencia mínima.</p>
        ) : (
          <ul>
            {lowStockProducts.map((p) => {
              const pct = p.minStockMilli > 0 ? Math.min(100, (p.stockMilli / p.minStockMilli) * 100) : 0;
              return (
                <li key={p.id} className="flex items-center gap-4 border-b border-line px-5 py-3.5 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-ink">{p.name}</div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="h-1.5 w-28 overflow-hidden rounded-full bg-sunk" aria-hidden="true">
                        <div className="h-full rounded-full bg-chile" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-sm text-ink-muted tabular-nums">
                        Hay <strong className="text-chile">{formatQty(p.stockMilli, p.baseUnit)}</strong> de{' '}
                        {formatQty(p.minStockMilli, p.baseUnit)} mínimo
                      </span>
                    </div>
                  </div>
                  <Button size="sm" variant="primary" onClick={() => onQuickRestock(p.id)}>
                    Registrar compra
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel>
        <PanelTitle className="border-b border-line px-5 py-4">
          Llevan días en el refri
          <span className="ml-2 font-normal text-ink-muted">
            {agingProducts.length === 0 ? 'todo fresco' : 'véndelos primero o márcalos como merma'}
          </span>
        </PanelTitle>
        {agingProducts.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-muted">
            Ningún lote ha pasado sus días máximos en refrigeración.
          </p>
        ) : (
          <ul>
            {[...agingProducts]
              .sort((a, b) => (b.daysInFridge ?? 0) - (a.daysInFridge ?? 0))
              .map((p) => (
                <li key={p.id} className="flex items-center gap-4 border-b border-line px-5 py-3.5 last:border-b-0">
                  <div className="numerals w-14 shrink-0 text-center text-[34px] font-extrabold text-mango">
                    {p.daysInFridge}
                    <div className="font-sans text-xs font-bold text-ink-muted">días</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-ink">{p.name}</div>
                    <div className="text-sm text-ink-muted">
                      Máximo {p.maxDaysInStock} días. Quedan {formatQty(p.stockMilli, p.baseUnit)}.
                    </div>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => onAdjust(p.id)}>
                    Registrar merma
                  </Button>
                </li>
              ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
