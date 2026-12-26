import React, { useState } from 'react';
import type { CashCutDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { tryCents } from './money-input';

/** Money that leaves or enters the drawer without a sale: ice, a supplier, more change. */
export function MoneyModal({
  cut,
  direction,
  onClose,
  onRefresh,
  onNotify,
}: {
  cut: CashCutDto;
  direction: 'in' | 'out';
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const cents = tryCents(amount);
  const out = direction === 'out';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cents) return;
    try {
      await posClient.addCashMovement({
        direction,
        amountCents: cents,
        concept: concept.trim() || (out ? 'Retiro' : 'Más cambio'),
        workerId: cut.workerId,
      });
      await onRefresh();
      onNotify(out ? `Sacaste ${formatMxn(cents)} de la caja` : `Metiste ${formatMxn(cents)} a la caja`);
      onClose();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Modal title={out ? 'Sacar dinero' : 'Meter dinero'} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <Field label="¿Cuánto?" hint={`En el cajón debe haber ${formatMxn(cut.expectedCashCents)}.`}>
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="field-control numerals text-4xl font-bold"
          />
        </Field>
        <Field label="¿Para qué? (opcional)">
          <input
            type="text"
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            placeholder={out ? 'Hielo, gasolina, proveedor…' : 'Más cambio'}
            className="field-control"
          />
        </Field>
        <ModalActions>
          <Button variant="ghost" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={!cents}>
            {out ? 'Sacar dinero' : 'Meter dinero'}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
