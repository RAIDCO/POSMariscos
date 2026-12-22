import React, { useState } from 'react';
import type { CashCutDto, WorkerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, Panel, SegmentedControl } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { formatTime } from '../../format-time';
import { tryCents } from './money-input';

/** Money that leaves or enters the drawer without a sale: ice, a supplier, more change. */
export function CashMovements({
  cut,
  workers,
  onRefresh,
  onNotify,
}: {
  cut: CashCutDto;
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [direction, setDirection] = useState<'in' | 'out'>('out');
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const [workerId, setWorkerId] = useState(cut.workerId);
  const cents = tryCents(amount);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cents) return;
    try {
      await posClient.addCashMovement({
        direction,
        amountCents: cents,
        concept: concept.trim(),
        workerId,
      });
      setAmount('');
      setConcept('');
      await onRefresh();
      onNotify(
        direction === 'out'
          ? `Salieron ${formatMxn(cents)} de la caja`
          : `Entraron ${formatMxn(cents)} a la caja`,
      );
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <h2 className="text-base font-extrabold text-ink">Dinero que entra o sale sin venta</h2>
        <SegmentedControl<'in' | 'out'>
          label="Entra o sale"
          value={direction}
          onChange={setDirection}
          options={[
            { value: 'out', label: 'Sale' },
            { value: 'in', label: 'Entra' },
          ]}
        />
      </div>
      <form onSubmit={(e) => void save(e)} className="flex flex-wrap items-end gap-3 px-5 py-4">
        <Field label="¿Cuánto?" className="w-28">
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="120"
            className="field-control numerals py-1.5 text-2xl font-bold"
          />
        </Field>
        <Field label="¿Para qué?" className="min-w-40 flex-1">
          <input
            type="text"
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            placeholder={direction === 'out' ? 'Hielo, gasolina, proveedor…' : 'Más cambio'}
            className="field-control"
          />
        </Field>
        <Field label="¿Quién?" className="w-36">
          <select
            value={workerId}
            onChange={(e) => setWorkerId(e.target.value)}
            className="field-control"
          >
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Field>
        <Button type="submit" disabled={!cents || concept.trim() === ''}>
          Anotar
        </Button>
      </form>
      {cut.movements.length > 0 && (
        <ul className="border-t border-line">
          {cut.movements.map((m) => (
            <li
              key={m.id}
              className="flex items-baseline gap-3 border-b border-line px-5 py-2 text-sm last:border-b-0"
            >
              <span className="text-ink-muted tabular-nums">{formatTime(m.createdAt)}</span>
              <span className="min-w-0 flex-1 truncate font-bold text-ink">
                {m.concept}
                {m.workerName && (
                  <span className="font-normal text-ink-muted">, {m.workerName}</span>
                )}
              </span>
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
    </Panel>
  );
}
