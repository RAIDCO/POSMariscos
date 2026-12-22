import React, { useState } from 'react';
import type { WorkerDto } from '../../../application/types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, ChoiceChip, Field, Panel } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { tryCents } from './money-input';

const USUAL = ['500', '1000', '1500', '2000'];

/** Opening with nothing in the drawer is possible, but only by saying so. */
export function ClosedDrawer({
  workers,
  onRefresh,
  onNotify,
}: {
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [opening, setOpening] = useState('');
  const [workerId, setWorkerId] = useState(workers[0]?.id ?? '');
  const cents = tryCents(opening);

  const open = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cents === null) return;
    try {
      await posClient.openCashCut(workerId, cents);
      await onRefresh();
      onNotify('Caja abierta');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="text-xl font-extrabold text-ink">La caja está cerrada</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Cuenta el dinero que dejas para dar cambio y abre el día.
      </p>
      <form onSubmit={(e) => void open(e)} className="mt-5 flex flex-wrap items-end gap-3">
        <Field label="Dinero para cambio" className="w-52">
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={opening}
            onChange={(e) => setOpening(e.target.value)}
            placeholder="0.00"
            className="field-control numerals text-3xl font-bold"
          />
        </Field>
        <Field label="¿Quién abre?" className="min-w-40 flex-1">
          <select
            value={workerId}
            onChange={(e) => setWorkerId(e.target.value)}
            className="field-control min-h-13"
          >
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Field>
        <Button type="submit" variant="primary" size="lg" disabled={cents === null}>
          Abrir caja
        </Button>
        <div className="flex w-full flex-wrap gap-1.5">
          {USUAL.map((pesos) => (
            <ChoiceChip key={pesos} selected={opening === pesos} onClick={() => setOpening(pesos)}>
              ${Number(pesos).toLocaleString('es-MX')}
            </ChoiceChip>
          ))}
          <ChoiceChip selected={opening === '0'} onClick={() => setOpening('0')}>
            Sin cambio
          </ChoiceChip>
        </div>
      </form>
    </Panel>
  );
}
