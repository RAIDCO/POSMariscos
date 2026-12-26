import React from 'react';
import type { ProfitReportDto, SaleDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import type { PaymentMethod } from '../../../domain/pricing';
import { Panel } from '../../components/ui/controls';

const METHOD: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
  fiado: 'Fiado',
};

export const payMethods = (sale: SaleDto): string =>
  sale.payments.map((p, i) => (i === 0 ? METHOD[p.method] : METHOD[p.method].toLowerCase())).join(' y ');

/** How much was sold, how it was paid, and what is left after what it cost. */
export function SalesSummary({
  sales,
  report,
}: {
  sales: SaleDto[];
  report: ProfitReportDto;
}): React.JSX.Element {
  const done = sales.filter((s) => s.status === 'completed');
  const byMethod = (Object.keys(METHOD) as PaymentMethod[])
    .map((method) => ({
      method,
      cents: done
        .flatMap((s) => s.payments)
        .filter((p) => p.method === method)
        .reduce((sum, p) => sum + p.amountCents, 0),
    }))
    .filter((m) => m.cents > 0);

  // Without a single cost written down, all of it would look like profit.
  const knowsCosts = report.costOfGoodsSoldCents > 0;
  const profit = report.netAfterShrinkageCents;

  return (
    <Panel className="flex flex-wrap items-start gap-x-12 gap-y-5 p-5 sm:p-6">
      <div>
        <div className="text-sm font-bold text-ink-muted">Vendido</div>
        <div className="numerals mt-1.5 text-[56px] font-extrabold text-ink sm:text-[64px]">
          {formatMxn(report.totalRevenueCents)}
        </div>
        <div className="text-sm text-ink-muted">
          {done.length === 1 ? '1 venta' : `${done.length} ventas`}
        </div>
      </div>

      <dl className="min-w-52 flex-1 self-center text-[15px]">
        {byMethod.map(({ method, cents }) => (
          <div key={method} className="flex items-baseline justify-between gap-4 py-0.5">
            <dt className="text-ink-muted">{METHOD[method]}</dt>
            <dd className="font-bold text-ink tabular-nums">{formatMxn(cents)}</dd>
          </div>
        ))}
      </dl>

      <div className="max-w-64">
        <div className="text-sm font-bold text-ink-muted">Ganancia</div>
        {knowsCosts ? (
          <>
            <div
              className={`numerals mt-1.5 text-[56px] font-extrabold sm:text-[64px] ${profit >= 0 ? 'text-limon' : 'text-chile'}`}
            >
              {formatMxn(profit)}
            </div>
            <div className="text-sm text-ink-muted">
              {report.revenueWithoutCostCents > 0
                ? `Es menos en realidad: no se sabe cuánto costó lo vendido por ${formatMxn(report.revenueWithoutCostCents)}.`
                : 'Ya sin lo que costó ni lo que se echó a perder.'}
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-ink-muted">
            Aparece cuando escribes cuánto pagaste, al agregar producto.
          </p>
        )}
      </div>
    </Panel>
  );
}
