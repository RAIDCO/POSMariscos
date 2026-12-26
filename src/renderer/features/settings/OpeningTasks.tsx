import React, { useState } from 'react';
import type { DemoDataStatusDto } from '../../../application/store-types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, Panel, PinInput } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

export function StartFromZero({
  demoData,
  workerId,
  onRefresh,
  onNotify,
}: {
  demoData: DemoDataStatusDto;
  workerId: string;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [asking, setAsking] = useState(false);

  const clear = async () => {
    try {
      const { backupPath } = await posClient.clearDemoData(workerId);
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
  factoryPin,
  onRefresh,
  onNotify,
}: {
  /** It is still 1234, which everybody knows. */
  factoryPin: boolean;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [changing, setChanging] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const mismatch = repeat !== '' && next !== repeat;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!(await posClient.changeManagerPin(current, next))) {
        setCurrent('');
        onNotify('Esa no es la clave de ahora.', 'error');
        return;
      }
      setCurrent('');
      setNext('');
      setRepeat('');
      setChanging(false);
      await onRefresh();
      onNotify('Clave cambiada. Úsala la próxima vez que entres.');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="text-lg font-extrabold text-ink">Clave del jefe</h2>
      <p className="mt-1 text-sm text-ink-muted">
        {factoryPin ? (
          <span className="font-bold text-mango">Sigue siendo 1234. Pon una que solo tú sepas.</span>
        ) : (
          'Con ella aparecen Productos, Ventas, Caja, Fiado y Ajustes.'
        )}
      </p>
      {changing ? (
        <form onSubmit={(e) => void save(e)} className="mt-4 space-y-3">
          <Field label="La de ahora">
            <PinInput value={current} onChange={setCurrent} autoFocus className="" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="La nueva" hint="De 4 a 8 números.">
              <PinInput value={next} onChange={setNext} className="" />
            </Field>
            <Field
              label="Otra vez la nueva"
              hint={mismatch ? <span className="font-bold text-chile">No son iguales.</span> : null}
            >
              <PinInput value={repeat} onChange={setRepeat} className="" aria-invalid={mismatch} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setChanging(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!current || !/^\d{4,8}$/.test(next) || next !== repeat}
            >
              Guardar clave
            </Button>
          </div>
        </form>
      ) : (
        <Button className="mt-4" onClick={() => setChanging(true)}>
          Cambiar clave
        </Button>
      )}
    </Panel>
  );
}
