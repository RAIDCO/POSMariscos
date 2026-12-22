import React, { useState } from 'react';
import { Copy, Printer } from 'lucide-react';
import type { BusinessProfileDto } from '../../../application/store-types';
import { formatCashCutTicketText } from '../../../application/ticket-format';
import type { CashCutDto, WorkerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, IconButton, Panel } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { formatDateTime, formatWhen } from '../../format-time';
import { BillCounter } from './BillCounter';
import { CashMovements } from './CashMovements';
import { ClosedDrawer } from './ClosedDrawer';
import { describeDifference, tryCents } from './money-input';

interface CashCutViewProps {
  cut: CashCutDto | null;
  history: CashCutDto[];
  workers: WorkerDto[];
  business: BusinessProfileDto;
  /** Who still has products waiting to be paid. */
  openAccounts: string[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}

export function CashCutView(props: CashCutViewProps): React.JSX.Element {
  const { cut, history, business, onNotify } = props;

  const copy = (c: CashCutDto) => {
    void navigator.clipboard
      .writeText(formatCashCutTicketText(c, business))
      .then(() => onNotify('Corte copiado. Pégalo en WhatsApp.'))
      .catch(() => onNotify('No se pudo copiar el corte.', 'error'));
  };
  const print = (c: CashCutDto) => {
    void posClient
      .printCashCutTicket(c.id)
      .then((r) =>
        r.printed
          ? onNotify('Corte enviado a la impresora')
          : onNotify(errorMessage(r.error ?? 'No printer configured'), 'error'),
      )
      .catch((err) => onNotify(errorMessage(err), 'error'));
  };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      <div className="space-y-4">
        {cut ? (
          <OpenDrawer {...props} cut={cut} onCopy={() => copy(cut)} />
        ) : (
          <ClosedDrawer {...props} />
        )}
        {cut && (
          <CashMovements
            cut={cut}
            workers={props.workers}
            onRefresh={props.onRefresh}
            onNotify={onNotify}
          />
        )}
      </div>

      <Panel className="overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 text-base font-extrabold text-ink">
          Cortes anteriores
        </h2>
        {history.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ink-muted">
            Aquí aparecerán los cortes cerrados.
          </p>
        ) : (
          <ul>
            {history.map((c) => {
              const diff = describeDifference(c.differenceCents ?? 0);
              return (
                <li
                  key={c.id}
                  className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-ink">
                      {c.closedAt ? formatDateTime(c.closedAt) : ''}
                    </div>
                    <div className="text-[13px] text-ink-muted">
                      {c.workerName} contó {formatMxn(c.countedCashCents ?? 0)}
                    </div>
                  </div>
                  <span className={`text-sm font-bold ${diff.tone}`}>{diff.text}</span>
                  <span className="flex">
                    <IconButton label="Copiar para WhatsApp" onClick={() => copy(c)}>
                      <Copy className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Imprimir" onClick={() => print(c)}>
                      <Printer className="h-4 w-4" />
                    </IconButton>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function OpenDrawer({
  cut,
  openAccounts,
  onCopy,
  onRefresh,
  onNotify,
}: CashCutViewProps & {
  cut: CashCutDto;
  onCopy: () => void;
}): React.JSX.Element {
  const [counted, setCounted] = useState('');
  const [counting, setCounting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const cents = tryCents(counted);
  const diff = cents !== null ? describeDifference(cents - cut.expectedCashCents) : null;
  const fromSales =
    cut.expectedCashCents - cut.openingCashCents - cut.cashInCents + cut.cashOutCents;

  const close = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cents === null) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    try {
      await posClient.closeCashCut(cut.id, cents);
      setCounted('');
      await onRefresh();
      onNotify('Caja cerrada. El corte quedó guardado.');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  const sums: [string, number][] = [
    ['Fondo con que se abrió', cut.openingCashCents],
    ['Ventas y abonos en efectivo', fromSales],
    ...(cut.cashInCents > 0 ? ([['Entró sin venta', cut.cashInCents]] as [string, number][]) : []),
    ...(cut.cashOutCents > 0
      ? ([['Salió sin venta', -cut.cashOutCents]] as [string, number][])
      : []),
  ];

  return (
    <Panel className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div>
          <div className="text-sm font-bold text-ink-muted">Debe haber en el cajón</div>
          <div className="numerals text-[72px] font-extrabold text-ink">
            {formatMxn(cut.expectedCashCents)}
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            La abrió {cut.workerName} {formatWhen(cut.openedAt)}
          </p>
        </div>
        <dl className="min-w-64 flex-1 text-sm">
          {sums.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-0.5">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="font-bold text-ink tabular-nums">{formatMxn(value)}</dd>
            </div>
          ))}
          <div className="mt-2 border-t border-line pt-2">
            <div className="flex items-baseline justify-between gap-4 py-0.5">
              <dt className="text-ink-muted">Transferencias</dt>
              <dd className="font-bold text-ink tabular-nums">
                {formatMxn(cut.expectedTransferCents)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-0.5">
              <dt className="text-ink-muted">Tarjeta</dt>
              <dd className="font-bold text-ink tabular-nums">
                {formatMxn(cut.expectedCardCents)}
              </dd>
            </div>
          </div>
        </dl>
      </div>

      <form
        onSubmit={(e) => void close(e)}
        className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-5"
      >
        <Field label="¿Cuánto efectivo contaste?" className="w-52">
          <input
            type="text"
            inputMode="decimal"
            value={counted}
            onChange={(e) => {
              setCounted(e.target.value);
              setConfirming(false);
            }}
            placeholder="0.00"
            className="field-control numerals text-3xl font-bold"
          />
        </Field>
        <Button size="lg" onClick={() => setCounting(true)}>
          Contar billetes
        </Button>
        {diff && (
          <span className={`numerals pb-2.5 text-[28px] font-bold ${diff.tone}`}>{diff.text}</span>
        )}
        {confirming && diff ? (
          <div className="flex w-full flex-wrap items-center gap-3 rounded-xl bg-sunk px-4 py-3">
            <p className="min-w-0 flex-1 font-bold text-ink">
              ¿Cerrar la caja con {formatMxn(cents ?? 0)}? Ya no se puede cambiar.
              {openAccounts.length > 0 && (
                <span className="block text-sm text-mango">
                  Todavía hay productos sin cobrar en la cuenta de {openAccounts.join(', ')}.
                </span>
              )}
            </p>
            <Button size="lg" variant="ghost" onClick={() => setConfirming(false)}>
              No
            </Button>
            <Button type="submit" variant="primary" size="lg">
              Sí, cerrar
            </Button>
          </div>
        ) : (
          <span className="ml-auto flex gap-2">
            <Button size="lg" variant="ghost" onClick={onCopy}>
              Copiar para WhatsApp
            </Button>
            <Button type="submit" variant="primary" size="lg" disabled={cents === null}>
              Cerrar caja
            </Button>
          </span>
        )}
      </form>

      {counting && (
        <BillCounter
          onUse={(total) => {
            setCounted((total / 100).toFixed(2));
            setCounting(false);
            setConfirming(false);
          }}
          onClose={() => setCounting(false)}
        />
      )}
    </Panel>
  );
}
