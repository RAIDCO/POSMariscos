import React, { useState } from 'react';
import type { CartItemDto } from '../../../application/types';
import { parsePesosToCents } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, PinInput } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';

export function PriceOverrideModal({
  item,
  workerId,
  asksPin,
  onRefresh,
  onNotify,
  onClose,
}: {
  item: CartItemDto;
  workerId: string;
  asksPin: boolean;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
  onClose: () => void;
}): React.JSX.Element {
  const [price, setPrice] = useState((item.effectiveUnitPriceCents / 100).toFixed(2));
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    let cents: number | null;
    try {
      cents = price.trim() === '' ? null : parsePesosToCents(price.replace(/[$,]/g, ''));
    } catch {
      setError('Escribe el precio con números, por ejemplo 180 o 180.50.');
      return;
    }
    try {
      await posClient.setCartItemPriceOverride(item.id, cents, workerId, pin || undefined);
      await onRefresh();
      onNotify(cents === null ? 'Volvió al precio normal' : 'Precio especial puesto');
      onClose();
    } catch (err) {
      setPin('');
      setError(errorMessage(err));
    }
  };

  return (
    <Modal
      title={`Precio especial: ${item.productName}`}
      onClose={onClose}
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <Field
          label={`Precio por ${item.baseUnit === 'kg' ? 'kilo' : 'pieza'}, solo en esta cuenta`}
          hint="Déjalo vacío para volver al precio normal."
        >
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={price}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              setPrice(e.target.value);
              setError(null);
            }}
            className="field-control numerals text-3xl font-bold"
          />
        </Field>
        {asksPin && (
          <Field label="Clave del jefe">
            <PinInput value={pin} onChange={setPin} />
          </Field>
        )}
        {error && <p className="text-sm font-bold text-chile">{error}</p>}
        <ModalActions>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={asksPin && pin.trim() === ''}>
            Poner este precio
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
