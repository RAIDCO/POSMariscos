import React, { useState } from 'react';
import type { WorkerDto } from '../../../application/types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Panel } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

export function PeopleView({
  workers,
  onRefresh,
  onNotify,
}: {
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [name, setName] = useState('');

  const run = async (action: () => Promise<unknown>, done: string): Promise<void> => {
    try {
      await action();
      await onRefresh();
      onNotify(done);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Panel className="mx-auto max-w-xl p-5 sm:p-6">
      <h2 className="text-lg font-extrabold text-ink">Quién atiende</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Cada persona tiene su propia cuenta en Vender, para atender a varios clientes a la vez.
      </p>
      <ul className="mt-4">
        {workers.map((w) => (
          <Person
            key={`${w.id}-${w.name}`}
            worker={w}
            onRename={(next) => run(() => posClient.renameWorker(w.id, next), 'Nombre cambiado')}
            onRemove={() =>
              run(() => posClient.archiveWorker(w.id), `${w.name} ya no aparece en Vender`)
            }
          />
        ))}
      </ul>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            () => posClient.createWorker(name.trim()),
            `${name.trim()} ya puede vender`,
          ).then(() => setName(''));
        }}
      >
        <input
          type="text"
          aria-label="Nombre de la persona"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre de otra persona"
          className="field-control flex-1"
        />
        <Button type="submit" variant="primary" disabled={!name.trim()}>
          Agregar
        </Button>
      </form>
    </Panel>
  );
}

function Person({
  worker,
  onRename,
  onRemove,
}: {
  worker: WorkerDto;
  onRename: (name: string) => Promise<void>;
  onRemove: () => Promise<void>;
}): React.JSX.Element {
  const [name, setName] = useState(worker.name);
  const [asking, setAsking] = useState(false);
  const changed = name.trim() !== '' && name.trim() !== worker.name;
  return (
    <li className="border-b border-line py-2">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) void onRename(name.trim());
        }}
      >
        <input
          type="text"
          aria-label={`Nombre de ${worker.name}`}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          className="field-control min-w-0 flex-1 font-bold"
        />
        {changed ? (
          <Button type="submit" variant="primary">
            Guardar
          </Button>
        ) : asking ? (
          <>
            <Button variant="danger" onClick={() => void onRemove()}>
              Sí, quitar
            </Button>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              No
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => setAsking(true)}>
            Quitar
          </Button>
        )}
      </form>
    </li>
  );
}
