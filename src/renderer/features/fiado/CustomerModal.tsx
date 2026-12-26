import React, { useState } from 'react';
import type { CustomerDto } from '../../../application/types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';

export function CustomerModal({
  customer,
  onSaved,
  onClose,
  onNotify,
}: {
  /** null registers a new one. */
  customer: CustomerDto | null;
  onSaved: (customerId: string) => Promise<void>;
  onClose: () => void;
  onNotify: Notify;
}): React.JSX.Element {
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [wholesale, setWholesale] = useState(customer?.alwaysWholesale ?? false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const saved = await posClient.upsertCustomer({
        ...(customer ? { id: customer.id } : {}),
        name: name.trim(),
        phone: phone.trim() || null,
        alwaysWholesale: wholesale,
      });
      await onSaved(saved.id);
      onNotify(customer ? `Datos de ${saved.name} guardados` : `${saved.name} ya está en la lista`);
      onClose();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Modal title={customer ? customer.name : 'Nuevo cliente'} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <Field label="Nombre o negocio">
          <input
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mariscos El Puerto, Don Roberto…"
            className="field-control text-lg font-bold"
          />
        </Field>
        <Field label="Teléfono (opcional)">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="449 123 4567"
            className="field-control"
          />
        </Field>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-ink">
          <input
            type="checkbox"
            checked={wholesale}
            onChange={(e) => setWholesale(e.target.checked)}
            className="h-5 w-5 accent-pino"
          />
          Siempre le doy precio de mayoreo
        </label>
        <ModalActions>
          <Button variant="ghost" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={!name.trim()}>
            Guardar
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
