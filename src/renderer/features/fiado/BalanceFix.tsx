import React, { useState } from 'react';
import type { CustomerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, PinInput, SegmentedControl } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { tryCents } from '../cash/money-input';

/** When what a customer owes was written down wrong, or part of it is forgiven. */
export function BalanceFix({
  customer,
  workerId,
  onDone,
  onNotify,
}: {
  customer: CustomerDto;
  workerId: string;
  onDone: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const owed = Math.max(0, customer.fiadoBalanceCents);
  const [direction, setDirection] = useState<'less' | 'more'>(owed > 0 ? 'less' : 'more');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const cents = tryCents(amount);
  const delta = (cents ?? 0) * (direction === 'less' ? -1 : 1);
  const after = customer.fiadoBalanceCents + delta;
  const tooMuch = delta < 0 && after < 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cents) return;
    try {
      await posClient.adjustFiadoBalance(customer.id, delta, reason.trim(), workerId, pin);
      await onDone();
      onNotify(`Saldo de ${customer.name} corregido`);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <form
      onSubmit={(e) => void save(e)}
      className="flex flex-wrap items-end gap-3 border-b border-line bg-hielo px-5 py-4"
    >
      <SegmentedControl<'less' | 'more'>
        label="Debe menos o debe más"
        value={direction}
        onChange={setDirection}
        options={[
          { value: 'less', label: 'Debe menos' },
          { value: 'more', label: 'Debe más' },
        ]}
      />
      <Field label="¿Cuánto?" className="w-28">
        <input
          type="text"
          inputMode="decimal"
          autoFocus
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="50"
          className="field-control numerals py-1.5 text-2xl font-bold"
        />
      </Field>
      <Field label="¿Por qué?" className="min-w-48 flex-1">
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Se anotó mal, se le hizo descuento…"
          className="field-control"
        />
      </Field>
      <Field label="PIN del encargado" className="w-32">
        <PinInput value={pin} onChange={setPin} />
      </Field>
      <Button
        type="submit"
        variant="primary"
        disabled={!cents || tooMuch || !reason.trim() || !pin.trim()}
      >
        Guardar saldo
      </Button>
      <p className={`w-full text-sm ${tooMuch ? 'font-bold text-chile' : 'text-ink-muted'}`}>
        {tooMuch
          ? `Solo debe ${formatMxn(owed)}.`
          : cents
            ? after >= 0
              ? `Quedará debiendo ${formatMxn(after)}.`
              : `Todavía tendrá ${formatMxn(-after)} a favor.`
            : `Hoy debe ${formatMxn(owed)}.`}
      </p>
    </form>
  );
}
