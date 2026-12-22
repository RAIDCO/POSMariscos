import React, { useState } from 'react';
import type { CartItemDto } from '../../../application/types';
import { parsePesosToCents } from '../../../domain/format';
import { Button, Field, PinInput } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';

export function PriceOverrideModal({
  item,
  onConfirm,
  onClose,
}: {
  item: CartItemDto;
  onConfirm: (newPriceCents: number | null, pin: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [price, setPrice] = useState((item.effectiveUnitPriceCents / 100).toFixed(2));
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      onConfirm(price.trim() === '' ? null : parsePesosToCents(price.replace(/[$,]/g, '')), pin);
    } catch {
      setError('Escribe el precio con números, por ejemplo 180 o 180.50.');
    }
  };

  return (
    <Modal
      title={`Precio especial: ${item.productName}`}
      subtitle="Lo autoriza el encargado con su PIN y queda anotado."
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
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
        <Field label="PIN del encargado">
          <PinInput value={pin} onChange={setPin} />
        </Field>
        {error && <p className="text-sm font-bold text-chile">{error}</p>}
        <ModalActions>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={pin.trim() === ''}>
            Autorizar precio
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
