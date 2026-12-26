import React, { useCallback, useEffect, useState } from 'react';
import type { ProfitReportDto, SaleDto, WorkerDto } from '../../../application/types';
import { formatMxn, formatQty } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { PageBar } from '../../components/layout/PageBar';
import { Badge } from '../../components/ui/Badge';
import { Button, EmptyState, Panel, SegmentedControl } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import {
  addDays,
  dayHeading,
  dayKey,
  type DayRange,
  formatTime,
  rangeOfDays,
  today,
} from '../../format-time';
import { SaleModal } from './SaleModal';
import { payMethods, SalesSummary } from './SalesSummary';

type Period = 'today' | 'yesterday' | 'week' | 'month';

const PAGE = 100;

const EMPTY: Record<Period, string> = {
  today: 'Hoy todavía no hay ventas',
  yesterday: 'Ayer no hubo ventas',
  week: 'No hubo ventas en estos 7 días',
  month: 'Este mes todavía no hay ventas',
};

function toRange(period: Period): DayRange {
  const day = today();
  if (period === 'today') return rangeOfDays(day);
  if (period === 'yesterday') return rangeOfDays(addDays(day, -1));
  if (period === 'week') return rangeOfDays(addDays(day, -6), day);
  return rangeOfDays(`${day.slice(0, 8)}01`, day);
}

/** What was sold, what was earned, and every sale to look at or cancel. */
export function HistoryPage({
  workers,
  onRefresh,
  onNotify,
}: {
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [period, setPeriod] = useState<Period>('today');
  const [data, setData] = useState<{ sales: SaleDto[]; report: ProfitReportDto } | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async (which: Period) => {
    const range = toRange(which);
    const [sales, report] = await Promise.all([
      posClient.listSalesInRange(range.fromIso, range.toIso),
      posClient.getProfitReport(range),
    ]);
    return { sales, report };
  }, []);

  useEffect(() => {
    let left = false;
    load(period)
      .then((next) => {
        if (!left) setData(next);
      })
      .catch((err: unknown) => onNotify(errorMessage(err), 'error'));
    return () => {
      left = true;
    };
  }, [period, load, onNotify]);

  const sales = data?.sales ?? [];
  const days = new Map<string, SaleDto[]>();
  for (const sale of sales.slice(0, shown)) {
    const day = dayKey(sale.createdAt);
    days.set(day, [...(days.get(day) ?? []), sale]);
  }
  const open = sales.find((s) => s.id === openId);

  return (
    <div className="flex h-full flex-col">
      <PageBar title="Ventas">
        <SegmentedControl<Period>
          label="Qué días ver"
          value={period}
          onChange={(next) => {
            setPeriod(next);
            setShown(PAGE);
          }}
          options={[
            { value: 'today', label: 'Hoy' },
            { value: 'yesterday', label: 'Ayer' },
            { value: 'week', label: '7 días' },
            { value: 'month', label: 'Este mes' },
          ]}
        />
      </PageBar>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
        {data && (
          <div className="mx-auto max-w-4xl space-y-4">
            {sales.length === 0 ? (
              <Panel>
                <EmptyState title={EMPTY[period]} />
              </Panel>
            ) : (
              <>
                <SalesSummary sales={sales} report={data.report} />
                <Panel className="overflow-hidden">
                  {[...days].map(([day, ofDay]) => (
                    <section key={day}>
                      {(period === 'week' || period === 'month') && (
                        <h2 className="border-b border-line bg-hielo px-4 py-2 text-sm font-extrabold text-ink sm:px-5">
                          {dayHeading(ofDay[0]?.createdAt ?? day)}
                        </h2>
                      )}
                      <ul>
                        {ofDay.map((s) => (
                          <SaleRow key={s.id} sale={s} onOpen={() => setOpenId(s.id)} />
                        ))}
                      </ul>
                    </section>
                  ))}
                </Panel>
                {sales.length > shown && (
                  <Button className="mx-auto flex" onClick={() => setShown((n) => n + PAGE)}>
                    Ver más ventas
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {open && (
        <SaleModal
          sale={open}
          workerId={workers[0]?.id ?? open.workerId}
          onClose={() => setOpenId(null)}
          onCancelled={async () => {
            await onRefresh();
            setData(await load(period));
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function SaleRow({ sale, onOpen }: { sale: SaleDto; onOpen: () => void }): React.JSX.Element {
  const cancelled = sale.status === 'voided';
  return (
    <li className="lazy-row border-b border-line last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        title={`Ver la venta ${sale.folio}`}
        className={`flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-hielo/60 sm:gap-4 sm:px-5 ${cancelled ? 'text-ink-faint' : 'text-ink'}`}
      >
        <span className="w-20 shrink-0 text-sm text-ink-muted tabular-nums">
          {formatTime(sale.createdAt)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">
            {sale.items
              .map((i) => `${i.productName} ${formatQty(i.qtyMilli, i.baseUnit)}`)
              .join(', ')}
          </span>
          {sale.customerName && (
            <span className="block text-[13px] text-ink-muted">{sale.customerName}</span>
          )}
        </span>
        <span className="shrink-0 text-right">
          <span
            className={`numerals block text-2xl font-bold ${cancelled ? 'line-through' : ''}`}
          >
            {formatMxn(sale.totalCents)}
          </span>
          {cancelled ? (
            <Badge tone="danger">Cancelada</Badge>
          ) : (
            <span className="block text-[13px] text-ink-muted">{payMethods(sale)}</span>
          )}
        </span>
      </button>
    </li>
  );
}
