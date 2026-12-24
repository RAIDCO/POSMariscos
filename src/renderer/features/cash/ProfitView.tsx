import React, { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import type { DateRangeInput } from '../../../application/store-types';
import type { ProfitReportDto, WorkerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Panel, PinInput, SegmentedControl } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { addDays, rangeOfDays, today } from '../../format-time';

type Period = 'today' | 'week' | 'month' | 'last_month' | 'all';

function toRange(period: Period): DateRangeInput {
  const day = today();
  const firstOfMonth = `${day.slice(0, 8)}01`;
  if (period === 'today') return rangeOfDays(day);
  if (period === 'week') return rangeOfDays(addDays(day, -6), day);
  if (period === 'month') return rangeOfDays(firstOfMonth, day);
  if (period === 'last_month') {
    const lastDay = addDays(firstOfMonth, -1);
    return rangeOfDays(`${lastDay.slice(0, 8)}01`, lastDay);
  }
  return { fromIso: null, toIso: null };
}

const countSales = (n: number) => `${n} ${n === 1 ? 'venta' : 'ventas'}`;

export function ProfitView({
  workers,
  onRefresh,
  onNotify,
}: {
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [period, setPeriod] = useState<Period>('today');
  const [pin, setPin] = useState('');
  const [report, setReport] = useState<ProfitReportDto | null>(null);

  const load = async (next: Period) => {
    try {
      setReport(await posClient.getProfitReport(pin, workers[0]?.id ?? '', toRange(next)));
      setPeriod(next);
      await onRefresh();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  if (!report) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(period);
        }}
        className="mx-auto mt-6 max-w-sm rounded-2xl border border-line bg-surface p-6 text-center"
      >
        <LockKeyhole className="mx-auto h-8 w-8 text-pino" />
        <h2 className="mt-3 text-xl font-extrabold text-ink">Costos y ganancia</h2>
        <p className="mt-1 text-sm text-ink-muted">Solo para el encargado.</p>
        <PinInput
          value={pin}
          onChange={setPin}
          autoFocus
          aria-label="PIN del encargado"
          placeholder="PIN"
          className="mt-5 text-center text-2xl"
        />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="mt-4 w-full"
          disabled={!pin.trim()}
        >
          Ver ganancia
        </Button>
      </form>
    );
  }

  const net = report.netAfterShrinkageCents;
  const margin =
    report.totalRevenueCents > 0 ? Math.round((net / report.totalRevenueCents) * 100) : 0;
  const sellers = report.salesByWorker.filter((w) => w.salesCount > 0);
  const best = Math.max(1, ...sellers.map((w) => w.totalCents));

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<Period>
          label="Periodo"
          value={period}
          onChange={(p) => void load(p)}
          className="flex-wrap"
          options={[
            { value: 'today', label: 'Hoy' },
            { value: 'week', label: '7 días' },
            { value: 'month', label: 'Este mes' },
            { value: 'last_month', label: 'Mes pasado' },
            { value: 'all', label: 'Todo' },
          ]}
        />
        <Button
          variant="ghost"
          onClick={() => {
            setReport(null);
            setPin('');
          }}
        >
          Ocultar
        </Button>
      </div>

      {/* Reads like the sum on a piece of paper: sold, minus cost, minus waste, what is left. */}
      <Panel className="p-5 sm:p-6">
        <SumRow
          label="Vendido"
          note={
            report.wholesaleRevenueCents > 0
              ? `${countSales(report.salesCount)}, ${formatMxn(report.wholesaleRevenueCents)} a mayoreo`
              : countSales(report.salesCount)
          }
          cents={report.totalRevenueCents}
        />
        <SumRow
          label="Lo que costó"
          note="Según el costo de cada compra"
          cents={-report.costOfGoodsSoldCents}
        />
        <SumRow label="Merma" note="Producto que se perdió" cents={-report.shrinkageCostCents} />
        <div className="mt-2 flex items-end justify-between gap-4 border-t-2 border-ink pt-4">
          <span>
            <span className="block text-lg font-extrabold text-ink">Ganancia</span>
            <span className="text-sm text-ink-muted">
              {report.totalRevenueCents > 0 && `${margin}% de lo vendido, `}
              {report.totalRevenueCents > 0 ? 'antes' : 'Antes'} de renta, luz y sueldos
            </span>
          </span>
          <span
            className={`numerals text-[64px] font-extrabold ${net >= 0 ? 'text-limon' : 'text-chile'}`}
          >
            {formatMxn(net)}
          </span>
        </div>
        {report.revenueWithoutCostCents > 0 && (
          <p className="mt-4 rounded-xl bg-mango-wash px-4 py-3 text-sm text-ink">
            <strong>
              De {formatMxn(report.revenueWithoutCostCents)} vendidos no se sabe el costo
            </strong>
            , así que la ganancia real es menor. Anota lo que pagas en Registrar compra y se va
            corrigiendo solo.
          </p>
        )}
      </Panel>

      {sellers.length > 0 && (
        <Panel className="p-5 sm:p-6">
          <h3 className="font-extrabold text-ink">Quién vendió</h3>
          <ul className="mt-3 space-y-3">
            {sellers.map((w) => (
              <li key={w.workerId} className="grid grid-cols-[7rem_1fr_auto] items-center gap-4">
                <span className="truncate font-bold text-ink">{w.workerName}</span>
                <span className="h-3 overflow-hidden rounded-full bg-sunk" aria-hidden="true">
                  <span
                    className="block h-full rounded-full bg-pino"
                    style={{ width: `${(w.totalCents / best) * 100}%` }}
                  />
                </span>
                <span className="text-right whitespace-nowrap">
                  <span className="numerals text-2xl font-bold text-ink">
                    {formatMxn(w.totalCents)}
                  </span>
                  <span className="ml-2 text-[13px] text-ink-muted">
                    {countSales(w.salesCount)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function SumRow({
  label,
  note,
  cents,
}: {
  label: string;
  note: string;
  cents: number;
}): React.JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <span>
        <span className="font-bold text-ink">{label}</span>
        <span className="ml-2 text-sm text-ink-muted">{note}</span>
      </span>
      <span className="numerals text-3xl font-bold text-ink">{formatMxn(cents)}</span>
    </div>
  );
}
