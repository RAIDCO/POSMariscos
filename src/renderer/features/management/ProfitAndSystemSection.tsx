import React, { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import type { ProfitReportDto, WorkerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import { Button } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

export { SystemAndAuditSection } from './SystemAndCloudSection';

interface ProfitReportSectionProps {
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

function Figure({
  label,
  value,
  tone = 'text-ink',
  note,
}: {
  label: string;
  value: number;
  tone?: string | undefined;
  note?: string | undefined;
}): React.JSX.Element {
  return (
    <div className="px-5 py-4">
      <div className="text-sm font-bold text-ink-muted">{label}</div>
      <div className={`numerals mt-1 text-[44px] font-extrabold ${tone}`}>{formatMxn(value)}</div>
      {note && <div className="mt-1 text-[13px] text-ink-muted">{note}</div>}
    </div>
  );
}

export function ProfitReportSection({
  workers,
  onRefresh,
  onNotify,
}: ProfitReportSectionProps): React.JSX.Element {
  const [pin, setPin] = useState<string>('');
  const [report, setReport] = useState<ProfitReportDto | null>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const rep = await posClient.getProfitReport(pin, workers[0]?.id ?? 'worker');
      setReport(rep);
      setPin('');
      await onRefresh();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  if (!report) {
    return (
      <form
        onSubmit={(e) => void handleUnlock(e)}
        className="mx-auto mt-6 max-w-sm rounded-2xl border border-line bg-surface p-6 text-center"
      >
        <LockKeyhole className="mx-auto h-8 w-8 text-cobalt" />
        <h2 className="mt-3 text-xl font-extrabold text-ink">Costos y ganancia</h2>
        <p className="mt-1 text-sm text-ink-muted">Solo el encargado. Cada vez que se abre queda en la bitácora.</p>
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          required
          aria-label="PIN del encargado"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="PIN"
          className="field-control mt-5 text-center text-2xl tracking-[0.5em]"
        />
        <Button type="submit" variant="primary" size="lg" className="mt-4 w-full" disabled={!pin.trim()}>
          Ver reporte
        </Button>
      </form>
    );
  }

  const maxWorker = Math.max(1, ...report.salesByWorker.map((w) => w.totalCents));
  const margin =
    report.totalRevenueCents > 0
      ? Math.round((report.netAfterShrinkageCents / report.totalRevenueCents) * 100)
      : 0;

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-1 divide-y divide-line rounded-2xl border border-line bg-surface sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
        <Figure
          label="Vendido"
          value={report.totalRevenueCents}
          note={`Menudeo ${formatMxn(report.retailRevenueCents)}, mayoreo ${formatMxn(report.wholesaleRevenueCents)}`}
        />
        <Figure label="Costo de lo vendido" value={report.costOfGoodsSoldCents} note="Con el costo real de cada lote" />
        <Figure label="Merma" value={report.shrinkageCostCents} tone="text-chile" note="Producto que se tiró o se echó a perder" />
        <Figure
          label="Ganancia neta"
          value={report.netAfterShrinkageCents}
          tone={report.netAfterShrinkageCents >= 0 ? 'text-limon' : 'text-chile'}
          note={`${margin}% de lo vendido; ${report.salesCount} ventas, ${report.voidedCount} canceladas`}
        />
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h3 className="font-extrabold text-ink">Ventas por persona</h3>
        <ul className="mt-4 space-y-3">
          {report.salesByWorker.map((w) => (
            <li key={w.workerId} className="grid grid-cols-[8rem_1fr_auto] items-center gap-4">
              <span className="truncate font-bold text-ink">{w.workerName}</span>
              <span className="h-3 overflow-hidden rounded-full bg-sunk" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-cobalt"
                  style={{ width: `${(w.totalCents / maxWorker) * 100}%` }}
                />
              </span>
              <span className="text-right">
                <span className="numerals text-2xl font-bold text-ink">{formatMxn(w.totalCents)}</span>
                <span className="ml-2 text-[13px] text-ink-muted">{w.salesCount} ventas</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex justify-end">
        <Button variant="ghost" onClick={() => setReport(null)}>
          Ocultar reporte
        </Button>
      </div>
    </div>
  );
}
