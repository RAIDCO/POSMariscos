import React, { useState } from 'react';
import type { CustomerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { tryCents } from '../cash/money-input';

/** When what a customer owes was written down wrong, or part of it is forgiven. */
export function BalanceModal({
  customer,
  workerId,
  onRefresh,
  onClose,
  onNotify,
}: {
  customer: CustomerDto;
  workerId: string;
  onRefresh: () => Promise<void>;
  onClose: () => void;
  onNotify: Notify;
}): React.JSX.Element {
  const [amount, setAmount] = useState('');
  const cents = tryCents(amount);
  const delta = cents === null ? 0 : cents - customer.fiadoBalanceCents;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (delta === 0) return;
    try {
      await posClient.adjustFiadoBalance(customer.id, delta, 'Saldo corregido', workerId);
      await onRefresh();
      onNotify(`${customer.name} ahora debe ${formatMxn(cents ?? 0)}`);
      onClose();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Modal title={`Corregir lo que debe ${customer.name}`} onClose={onClose}>
      <form onSubmit={(e) => void save(e)}>
        <Field
          label="¿Cuánto debe en realidad?"
          hint={`Está anotado que debe ${formatMxn(Math.max(0, customer.fiadoBalanceCents))}. Si te pagó, mejor usa Abono.`}
        >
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
        <ModalActions>
          <Button variant="ghost" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={delta === 0}>
            Corregir
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
