import React, { useState } from 'react';
import { formatCashCutTicketText } from '../../../application/ticket-format';
import type { CashCutDto, WorkerDto } from '../../../application/types';
import { formatMxn, parsePesosToCents } from '../../../domain/format';
import { posClient } from '../../api';
import { Button, Field } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { formatDateTime, formatWhen } from '../../format-time';

interface CashCutSectionProps {
  activeCashCut: CashCutDto | null;
  cashCuts: CashCutDto[];
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

function tryCents(input: string): number | null {
  try {
    return parsePesosToCents(input.replace(/[$,\s]/g, ''));
  } catch {
    return null;
  }
}

function differenceLabel(diff: number): { text: string; tone: string } {
  if (diff === 0) return { text: 'Cuadra exacto', tone: 'text-limon' };
  return diff > 0
    ? { text: `Sobran ${formatMxn(diff)}`, tone: 'text-mango' }
    : { text: `Faltan ${formatMxn(-diff)}`, tone: 'text-chile' };
}

export function CashCutSection({
  activeCashCut,
  cashCuts,
  workers,
  onRefresh,
  onNotify,
}: CashCutSectionProps): React.JSX.Element {
  const [openingInput, setOpeningInput] = useState<string>('');
  const [openerId, setOpenerId] = useState<string>(workers[0]?.id ?? '');
  const [countedInput, setCountedInput] = useState<string>('');
  const counted = tryCents(countedInput);
  const history = cashCuts.filter((c) => c.status === 'closed');

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await posClient.openCashCut(openerId, tryCents(openingInput) ?? 0);
      setOpeningInput('');
      await onRefresh();
      onNotify('Caja abierta');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  const handleClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCashCut || counted === null) return;
    try {
      await posClient.closeCashCut(activeCashCut.id, counted);
      setCountedInput('');
      await onRefresh();
      onNotify('Corte cerrado');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      {activeCashCut ? (
        <form onSubmit={(e) => void handleClose(e)} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <p className="text-sm text-ink-muted">
            Caja abierta por {activeCashCut.workerName} {formatWhen(activeCashCut.openedAt)}
          </p>
          <div className="mt-2 text-sm font-bold text-ink-muted">Debe haber en el cajón</div>
          <div className="numerals text-[72px] font-extrabold text-ink">{formatMxn(activeCashCut.expectedCashCents)}</div>

          <dl className="mt-3 grid grid-cols-2 gap-y-3 border-y border-line py-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-ink-muted">Fondo inicial</dt>
              <dd className="numerals text-2xl font-bold text-ink">{formatMxn(activeCashCut.openingCashCents)}</dd>
            </div>
            <div className="border-l border-line pl-4">
              <dt className="text-ink-muted">Efectivo ventas/abonos</dt>
              <dd className="numerals text-2xl font-bold text-limon">
                {formatMxn(activeCashCut.expectedCashCents - activeCashCut.openingCashCents)}
              </dd>
            </div>
            <div className="sm:border-l sm:border-line sm:pl-4">
              <dt className="text-ink-muted">Transferencias</dt>
              <dd className="numerals text-2xl font-bold text-cobalt">{formatMxn(activeCashCut.expectedTransferCents)}</dd>
            </div>
            <div className="border-l border-line pl-4">
              <dt className="text-ink-muted">Tarjeta / Terminal</dt>
              <dd className="numerals text-2xl font-bold text-ink">{formatMxn(activeCashCut.expectedCardCents)}</dd>
            </div>
          </dl>

          <div className="mt-5 flex flex-wrap items-end gap-4">
            <Field label="Efectivo contado" className="w-56">
              <input
                type="text"
                inputMode="decimal"
                required
                value={countedInput}
                onChange={(e) => setCountedInput(e.target.value)}
                placeholder="0.00"
                className="field-control numerals text-3xl font-bold"
              />
            </Field>
            {counted !== null && countedInput.trim() !== '' && (
              <span className={`pb-3 text-lg font-bold ${differenceLabel(counted - activeCashCut.expectedCashCents).tone}`}>
                {differenceLabel(counted - activeCashCut.expectedCashCents).text}
              </span>
            )}
            <div className="ml-auto flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(formatCashCutTicketText(activeCashCut))
                    .then(() => onNotify('Resumen del corte copiado para WhatsApp'))
                    .catch(() => onNotify('No se pudo copiar el corte.', 'error'));
                }}
              >
                Copiar corte
              </Button>
              <Button type="submit" variant="primary" size="lg" disabled={counted === null}>
                Cerrar corte
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <form onSubmit={(e) => void handleOpen(e)} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="text-xl font-extrabold text-ink">La caja está cerrada</h2>
          <p className="mt-1 text-sm text-ink-muted">Cuenta el fondo para el cambio y abre el turno.</p>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Fondo inicial">
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                placeholder="1500.00"
                className="field-control numerals text-3xl font-bold"
              />
            </Field>
            <Field label="Abre">
              <select value={openerId} onChange={(e) => setOpenerId(e.target.value)} className="field-control">
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="mt-5 flex justify-end border-t border-line pt-4">
            <Button type="submit" variant="primary" size="lg" disabled={tryCents(openingInput || '0') === null}>
              Abrir caja
            </Button>
          </div>
        </form>
      )}

      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <h2 className="border-b border-line px-5 py-4 text-base font-extrabold text-ink">Cortes anteriores</h2>
        {history.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ink-muted">Aquí aparecerán los cortes cerrados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cerró</th>
                  <th className="num">Esperado</th>
                  <th className="num">Contado</th>
                  <th className="num">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {history.map((cc) => {
                  const diff = cc.differenceCents !== null ? differenceLabel(cc.differenceCents) : null;
                  return (
                    <tr key={cc.id}>
                      <td className="whitespace-nowrap text-ink-muted">
                        {cc.closedAt ? formatDateTime(cc.closedAt) : ''}
                        <div className="text-[13px]">{cc.workerName}</div>
                      </td>
                      <td className="num">{formatMxn(cc.expectedCashCents)}</td>
                      <td className="num">{cc.countedCashCents !== null ? formatMxn(cc.countedCashCents) : ''}</td>
                      <td className={`num font-bold ${diff?.tone ?? ''}`}>{diff?.text ?? ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
