import React, { useState } from 'react';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, ChoiceChip, Field } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { tryCents } from './money-input';

const USUAL = ['500', '1000', '1500', '2000'];

/** Opening with nothing in the drawer is possible, but only by saying so. */
export function OpenCashForm({
  workerId,
  onOpened,
  onNotify,
}: {
  workerId: string;
  onOpened: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [opening, setOpening] = useState('');
  const cents = tryCents(opening);

  const open = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cents === null) return;
    try {
      await posClient.openCashCut(workerId, cents);
      await onOpened();
      onNotify('Caja abierta');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <form onSubmit={(e) => void open(e)}>
      <Field label="¿Con cuánto cambio empiezas?">
        <input
          type="text"
          inputMode="decimal"
          autoFocus
          value={opening}
          onChange={(e) => setOpening(e.target.value)}
          placeholder="0.00"
          className="field-control numerals text-4xl font-bold"
        />
      </Field>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {USUAL.map((pesos) => (
          <ChoiceChip key={pesos} selected={opening === pesos} onClick={() => setOpening(pesos)}>
            ${Number(pesos).toLocaleString('es-MX')}
          </ChoiceChip>
        ))}
        <ChoiceChip selected={opening === '0'} onClick={() => setOpening('0')}>
          Sin cambio
        </ChoiceChip>
      </div>
      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="mt-5 w-full"
        disabled={cents === null}
      >
        Abrir caja
      </Button>
    </form>
  );
}
