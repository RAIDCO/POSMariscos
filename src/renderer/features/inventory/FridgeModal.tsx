import React, { useState } from 'react';
import type { FridgeDto } from '../../../application/store-types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field } from '../../components/ui/controls';
import { Modal } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';

export function FridgeModal({
  fridge,
  suggestedName,
  productCount,
  onSaved,
  onClose,
  onRefresh,
  onNotify,
}: {
  /** null adds a new one. */
  fridge: FridgeDto | null;
  suggestedName: string;
  productCount: number;
  onSaved?: ((fridge: FridgeDto) => void) | undefined;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [name, setName] = useState(fridge?.name ?? suggestedName);

  const run = async (action: () => Promise<string>) => {
    try {
      const done = await action();
      await onRefresh();
      onNotify(done);
      onClose();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Modal title={fridge ? fridge.name : 'Otro refri'} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void run(async () => {
            const saved = await posClient.saveFridge({
              ...(fridge ? { id: fridge.id } : {}),
              name: name.trim(),
            });
            onSaved?.(saved);
            return fridge ? 'Nombre cambiado' : `${saved.name} agregado`;
          });
        }}
      >
        <Field
          label="Nombre"
          hint="Un número o como ustedes le digan: el de la entrada, el congelador…"
        >
          <input
            type="text"
            required
            autoFocus
            maxLength={40}
            value={name}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setName(e.target.value)}
            className="field-control text-lg font-bold"
          />
        </Field>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          {fridge ? (
            <Button
              variant="ghost"
              className="text-chile"
              title="Los productos no se borran"
              onClick={() =>
                void run(async () => {
                  await posClient.archiveFridge(fridge.id);
                  return productCount > 0
                    ? `${fridge.name} quitado. Sus productos quedaron sin refri.`
                    : `${fridge.name} quitado`;
                })
              }
            >
              Quitar este refri
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" variant="primary" disabled={name.trim() === ''}>
            {fridge ? 'Guardar nombre' : 'Agregar refri'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
