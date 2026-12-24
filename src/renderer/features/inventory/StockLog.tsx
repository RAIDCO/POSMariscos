import React, { useState } from 'react';
import type { StockMovementDto, StockMovementKind } from '../../../application/store-types';
import { formatQty } from '../../../domain/format';
import { plainText } from '../../components/products/product-search';
import { ProductPicture } from '../../components/products/ProductPicture';
import { EmptyState, Panel, SegmentedControl } from '../../components/ui/controls';
import { dayHeading, dayKey, formatTime } from '../../format-time';

const KIND: Record<StockMovementKind, { label: string; entry: boolean }> = {
  purchase: { label: 'Compra', entry: true },
  count_in: { label: 'Conteo corregido', entry: true },
  count_out: { label: 'Conteo corregido', entry: false },
  home_use: { label: 'Para casa', entry: false },
  shrinkage: { label: 'Merma', entry: false },
  other: { label: 'Otra salida', entry: false },
};

/** Written by the program each time something comes in or goes out; nobody has to fill it in. */
export function StockLog({ movements }: { movements: StockMovementDto[] }): React.JSX.Element {
  const [show, setShow] = useState<'all' | 'in' | 'out'>('all');
  const [query, setQuery] = useState('');
  const wanted = plainText(query);
  const shown = movements.filter(
    (m) =>
      (show === 'all' || KIND[m.kind].entry === (show === 'in')) &&
      plainText(`${m.productName} ${m.supplierName ?? ''} ${m.fridgeName ?? ''}`).includes(wanted),
  );
  const days = new Map<string, StockMovementDto[]>();
  for (const m of shown) days.set(dayKey(m.at), [...(days.get(dayKey(m.at)) ?? []), m]);

  if (movements.length === 0) {
    return (
      <EmptyState title="Todavía no entra ni sale nada">
        Cada compra, merma o producto para casa queda anotado aquí solo, con su fecha y hora.
      </EmptyState>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          aria-label="Buscar movimiento"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar producto o proveedor"
          className="field-control max-w-sm"
        />
        <SegmentedControl<'all' | 'in' | 'out'>
          label="Qué ver"
          value={show}
          onChange={setShow}
          options={[
            { value: 'all', label: 'Todo' },
            { value: 'in', label: 'Entradas' },
            { value: 'out', label: 'Salidas' },
          ]}
        />
      </div>

      {[...days.values()].map((rows) => (
        <section key={rows[0]!.id}>
          <h2 className="mb-2 font-extrabold text-ink">{dayHeading(rows[0]!.at)}</h2>
          <Panel>
            <ul>
              {rows.map((m) => (
                <Movement key={m.id} movement={m} />
              ))}
            </ul>
          </Panel>
        </section>
      ))}
      {shown.length === 0 && (
        <p className="py-10 text-center text-sm text-ink-muted">No hay movimientos así.</p>
      )}
      <p className="text-center text-[13px] text-ink-muted">
        Lo que se vende está en Caja, en Ventas.
      </p>
    </div>
  );
}

function Movement({ movement: m }: { movement: StockMovementDto }): React.JSX.Element {
  const { label, entry } = KIND[m.kind];
  const details = [
    m.presentationName,
    m.supplierName ? (m.kind === 'purchase' ? m.supplierName : `de ${m.supplierName}`) : null,
    m.fridgeName,
    m.workerName ? `lo anotó ${m.workerName}` : null,
    m.note,
  ].filter(Boolean);
  return (
    <li className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
      <span className="w-20 shrink-0 text-[13px] whitespace-nowrap text-ink-muted tabular-nums">
        {formatTime(m.at)}
      </span>
      <ProductPicture
        product={{ id: m.productId, icon: m.productIcon, photoAt: m.productPhotoAt }}
        size="sm"
      />
      <div className="min-w-0 flex-1">
        <div className="font-bold text-ink">{m.productName}</div>
        <div className="text-[13px] text-ink-muted">
          {label}
          {details.length > 0 && `, ${details.join(', ')}`}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className={`numerals text-2xl font-bold ${entry ? 'text-limon' : 'text-ink'}`}>
          {entry ? '+' : '−'}
          {formatQty(m.qtyMilli, m.baseUnit)}
        </div>
        {m.remainingMilli !== null && m.remainingMilli < m.qtyMilli && (
          <div className="text-[13px] text-ink-muted">
            {m.remainingMilli > 0
              ? `quedan ${formatQty(m.remainingMilli, m.baseUnit)}`
              : 'ya se acabó'}
          </div>
        )}
      </div>
    </li>
  );
}
