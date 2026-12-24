import React, { useEffect, useState } from 'react';
import type { CartDto, SaleDto, WorkerDto } from '../../../application/types';
import { formatMxn, formatQty } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Badge } from '../../components/ui/Badge';
import { Button, EmptyState, IconButton, Panel } from '../../components/ui/controls';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { errorMessage } from '../../error-messages';
import { addDays, dayHeading, formatTime, rangeOfDays, today } from '../../format-time';
import { SaleModal } from './SaleModal';

export const METHOD_LABEL: Record<SaleDto['payments'][number]['method'], string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
  fiado: 'Fiado',
};

/** The sales of one day, with arrows to go back. */
export function SalesView({
  latestSales,
  workers,
  activeCart,
  onSwitchToSales,
  onRefresh,
  onNotify,
}: {
  /** Changes after every sale or cancellation, so the day shown is loaded again. */
  latestSales: SaleDto[];
  workers: WorkerDto[];
  activeCart: CartDto | undefined;
  onSwitchToSales: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [day, setDay] = useState(today);
  const [sales, setSales] = useState<SaleDto[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const { fromIso, toIso } = rangeOfDays(day);
    posClient
      .listSalesInRange(fromIso, toIso)
      .then((rows) => !cancelled && setSales(rows))
      .catch((err: unknown) => onNotify(errorMessage(err), 'error'));
    return () => {
      cancelled = true;
    };
  }, [day, latestSales, onNotify]);

  const valid = (sales ?? []).filter((s) => s.status === 'completed');
  const byMethod = new Map<string, number>();
  for (const p of valid.flatMap((s) => s.payments)) {
    byMethod.set(
      METHOD_LABEL[p.method],
      (byMethod.get(METHOD_LABEL[p.method]) ?? 0) + p.amountCents,
    );
  }
  const open = sales?.find((s) => s.id === openId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-1">
          <IconButton label="Día anterior" onClick={() => setDay(addDays(day, -1))}>
            <ChevronLeft className="h-5 w-5" />
          </IconButton>
          <span className="min-w-36 text-center text-lg font-extrabold text-ink">
            {dayHeading(`${day}T18:00:00Z`)}
          </span>
          <IconButton
            label="Día siguiente"
            disabled={day >= today()}
            className="disabled:opacity-30"
            onClick={() => setDay(addDays(day, 1))}
          >
            <ChevronRight className="h-5 w-5" />
          </IconButton>
          <input
            type="date"
            aria-label="Elegir día"
            max={today()}
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
            className="field-control ml-1 w-40 py-1.5"
          />
        </div>
        {valid.length > 0 && (
          <p className="text-sm text-ink-muted">
            <span className="numerals mr-2 text-3xl font-extrabold text-ink">
              {formatMxn(valid.reduce((sum, s) => sum + s.totalCents, 0))}
            </span>
            {valid.length === 1 ? '1 venta' : `${valid.length} ventas`}:{' '}
            {[...byMethod]
              .map(([name, cents]) => `${name.toLowerCase()} ${formatMxn(cents)}`)
              .join(', ')}
          </p>
        )}
      </div>

      {sales !== null && sales.length > 0 && (
        <p className="text-sm text-ink-muted">
          Toca una venta para ver su ticket, corregirla o cancelarla.
        </p>
      )}
      <Panel className="overflow-x-auto">
        {sales?.length === 0 ? (
          <EmptyState
            title={day === today() ? 'Hoy todavía no hay ventas' : 'Ese día no hubo ventas'}
          />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th className="num">Folio</th>
                <th>Hora</th>
                <th>Atendió</th>
                <th>Cliente</th>
                <th>Productos</th>
                <th>Pago</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {(sales ?? []).map((s) => {
                const voided = s.status === 'voided';
                return (
                  <tr
                    key={s.id}
                    onClick={() => setOpenId(s.id)}
                    className={`cursor-pointer ${voided ? 'text-ink-faint' : ''}`}
                  >
                    <td className="num">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="numerals text-xl"
                        aria-label={`Ver venta ${s.folio}`}
                      >
                        {s.folio}
                      </Button>
                    </td>
                    <td className="whitespace-nowrap tabular-nums">{formatTime(s.createdAt)}</td>
                    <td className="font-bold">{s.workerName}</td>
                    <td>
                      {s.customerName ?? 'Mostrador'}
                      {s.priceList === 'wholesale' && <Badge className="ml-1.5">Mayoreo</Badge>}
                    </td>
                    <td className="max-w-80 truncate text-ink-muted">
                      {s.items
                        .map((i) => `${i.productName} ${formatQty(i.qtyMilli, i.baseUnit)}`)
                        .join(', ')}
                    </td>
                    <td className="whitespace-nowrap">
                      {voided ? (
                        <Badge tone="danger">Cancelada</Badge>
                      ) : (
                        s.payments.map((p) => METHOD_LABEL[p.method]).join(' y ')
                      )}
                    </td>
                    <td
                      className={`num numerals text-xl font-bold ${voided ? 'line-through' : ''}`}
                    >
                      {formatMxn(s.totalCents)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>

      {open && (
        <SaleModal
          sale={open}
          activeCart={activeCart}
          workerId={activeCart?.workerId ?? workers[0]?.id ?? ''}
          onSwitchToSales={onSwitchToSales}
          onClose={() => setOpenId(null)}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
