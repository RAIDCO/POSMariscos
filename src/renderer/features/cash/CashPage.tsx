import React, { useState } from 'react';
import type { CashCutDto, WorkerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import type { Notify } from '../../components/layout/navigation-types';
import { PageBar } from '../../components/layout/PageBar';
import { Button, Panel } from '../../components/ui/controls';
import { formatDateTime, formatTime, formatWhen } from '../../format-time';
import { CloseCashForm } from './CloseCashForm';
import { describeDifference } from './money-input';
import { MoneyModal } from './MoneyModal';
import { OpenCashForm } from './OpenCashForm';

interface CashPageProps {
  cut: CashCutDto | null;
  history: CashCutDto[];
  workers: WorkerDto[];
  openAccounts: string[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}

/** The drawer: what should be in it, money in and out, and closing the day. */
export function CashPage(props: CashPageProps): React.JSX.Element {
  const { cut, history, workers, onRefresh, onNotify } = props;
  return (
    <div className="flex h-full flex-col">
      <PageBar title="Caja" />
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
        <div className="mx-auto grid max-w-6xl items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
          {cut ? (
            <OpenDrawer key={cut.id} {...props} cut={cut} />
          ) : (
            <Panel className="p-5 sm:p-6">
              <h2 className="mb-4 text-xl font-extrabold text-ink">La caja está cerrada</h2>
              <OpenCashForm
                workerId={workers[0]?.id ?? ''}
                onOpened={onRefresh}
                onNotify={onNotify}
              />
            </Panel>
          )}

          <Panel className="overflow-hidden">
            <h2 className="border-b border-line px-5 py-4 text-base font-extrabold text-ink">
              Días anteriores
            </h2>
            {history.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-ink-muted">
                Aquí aparece cada caja que cierras.
              </p>
            ) : (
              <ul>
                {history.map((c) => {
                  const diff = describeDifference(c.differenceCents ?? 0);
                  return (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-b-0"
                    >
                      <span>
                        <span className="numerals block text-2xl font-bold text-ink">
                          {formatMxn(c.countedCashCents ?? 0)}
                        </span>
                        <span className="text-[13px] text-ink-muted">
                          {c.closedAt ? formatDateTime(c.closedAt) : ''}
                        </span>
                      </span>
                      <span className={`text-sm font-bold ${diff.tone}`}>{diff.text}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function OpenDrawer({
  cut,
  openAccounts,
  onRefresh,
  onNotify,
}: CashPageProps & { cut: CashCutDto }): React.JSX.Element {
  const [moving, setMoving] = useState<'in' | 'out' | null>(null);
  const fromSales =
    cut.expectedCashCents - cut.openingCashCents - cut.cashInCents + cut.cashOutCents;
  const sums: [string, number][] = [
    ['Cambio con que se abrió', cut.openingCashCents],
    ['Ventas y abonos en efectivo', fromSales],
    ['Dinero que metiste', cut.cashInCents],
    ['Dinero que sacaste', -cut.cashOutCents],
  ];

  return (
    <Panel className="space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div>
          <div className="text-sm font-bold text-ink-muted">Debe haber en el cajón</div>
          <div className="numerals mt-1.5 text-[64px] font-extrabold text-ink sm:text-[72px]">
            {formatMxn(cut.expectedCashCents)}
          </div>
          <p className="mt-1 text-sm text-ink-muted">Se abrió {formatWhen(cut.openedAt)}</p>
        </div>
        <dl className="min-w-60 flex-1 self-center text-[15px]">
          {sums
            .filter(([, cents], i) => i < 2 || cents !== 0)
            .map(([label, cents]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 py-0.5">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="font-bold text-ink tabular-nums">{formatMxn(cents)}</dd>
              </div>
            ))}
        </dl>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setMoving('out')}>Sacar dinero</Button>
        <Button onClick={() => setMoving('in')}>Meter dinero</Button>
      </div>
      {cut.movements.length > 0 && (
        <ul className="rounded-xl bg-hielo px-4 py-1.5">
          {cut.movements.map((m) => (
            <li key={m.id} className="flex items-baseline gap-3 py-1 text-sm">
              <span className="text-ink-muted tabular-nums">{formatTime(m.createdAt)}</span>
              <span className="min-w-0 flex-1 truncate font-bold text-ink">{m.concept}</span>
              <span
                className={`numerals text-xl font-bold ${m.direction === 'in' ? 'text-limon' : 'text-ink'}`}
              >
                {m.direction === 'in' ? '+' : '−'}
                {formatMxn(m.amountCents)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <CloseCashForm
        cut={cut}
        openAccounts={openAccounts}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />
      {moving && (
        <MoneyModal
          cut={cut}
          direction={moving}
          onClose={() => setMoving(null)}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}
    </Panel>
  );
}
