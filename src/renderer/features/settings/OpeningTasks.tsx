import React, { useState } from 'react';
import type { DemoDataStatusDto } from '../../../application/store-types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, Panel, PinInput } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

export function StartFromZero({
  pin,
  demoData,
  workerId,
  onRefresh,
  onNotify,
}: {
  pin: string;
  demoData: DemoDataStatusDto;
  workerId: string;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [asking, setAsking] = useState(false);

  const clear = async () => {
    try {
      const { backupPath } = await posClient.clearDemoData(workerId, pin);
      await onRefresh();
      onNotify(`Listo, empieza de cero. Lo anterior quedó respaldado en ${backupPath}`);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="text-lg font-extrabold text-ink">Quitar los datos de ejemplo</h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-muted">
        Hay ocho productos inventados y unos clientes para practicar. Cuando estén listos para
        vender de verdad, bórralos. Tus productos se quedan con su precio y su foto; lo que hay de
        cada uno se vuelve a contar.
        {demoData.salesCount > 0 &&
          ` También se borran las ${demoData.salesCount} ventas hechas hasta ahora.`}{' '}
        Se guarda una copia antes.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {asking ? (
          <>
            <Button variant="danger" onClick={() => void clear()}>
              Sí, borrar lo de ejemplo
            </Button>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Todavía no
            </Button>
          </>
        ) : (
          <Button onClick={() => setAsking(true)}>Empezar de cero</Button>
        )}
      </div>
    </Panel>
  );
}

export function ChangePin({
  pin,
  onPinChanged,
  onNotify,
}: {
  pin: string;
  onPinChanged: (pin: string) => void;
  onNotify: Notify;
}): React.JSX.Element {
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const mismatch = repeat !== '' && next !== repeat;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!(await posClient.changeManagerPin(pin, next))) {
        onNotify('El PIN cambió mientras tanto. Sal de instalación y vuelve a entrar.', 'error');
        return;
      }
      onPinChanged(next);
      setNext('');
      setRepeat('');
      onNotify('PIN del encargado cambiado');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="text-lg font-extrabold text-ink">PIN del encargado</h2>
      <p className="mt-1 text-sm text-ink-muted">
        {pin === '1234' ? (
          <span className="font-bold text-mango">
            Sigue siendo 1234, el de fábrica. Cámbialo antes de abrir.
          </span>
        ) : (
          'Se pide para cancelar ventas, cambiar precios y ver la ganancia.'
        )}
      </p>
      <form onSubmit={(e) => void save(e)} className="mt-4 flex flex-wrap items-end gap-3">
        <Field label="PIN nuevo, de 4 a 8 números">
          <PinInput value={next} onChange={setNext} className="w-48" />
        </Field>
        <Field label={mismatch ? 'No es igual al nuevo' : 'Repite el nuevo'}>
          <PinInput value={repeat} onChange={setRepeat} className="w-48" aria-invalid={mismatch} />
        </Field>
        <Button type="submit" disabled={!/^\d{4,8}$/.test(next) || next !== repeat}>
          Cambiar PIN
        </Button>
      </form>
    </Panel>
  );
}
