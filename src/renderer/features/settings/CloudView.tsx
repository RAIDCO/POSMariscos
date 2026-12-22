import React, { useState } from 'react';
import type { HealthStatusDto } from '../../../application/types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, Panel, PinInput } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { formatWhen } from '../../format-time';

type Task = 'save' | 'test' | 'sync' | 'backup';

export function CloudView({
  health,
  workerId,
  onRefresh,
  onNotify,
}: {
  health: HealthStatusDto;
  workerId: string;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const cloud = health.cloudSync;
  const configured = Boolean(cloud?.configured);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<Task | null>(null);

  const run = async (task: Task, action: () => Promise<void>) => {
    setBusy(task);
    try {
      await action();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  const syncNow = () =>
    run('sync', async () => {
      const result = await posClient.syncPendingOutbox();
      await onRefresh();
      if (result.error) onNotify(result.error, 'error');
      else
        onNotify(
          result.syncedCount === 0
            ? 'Todo estaba al día'
            : `${result.syncedCount} cambios subidos a la nube`,
        );
    });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Panel className="flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-extrabold text-ink">Copia en esta computadora</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {health.lastBackupAt
              ? `La última se hizo ${formatWhen(health.lastBackupAt)}.`
              : 'Todavía no se ha hecho ninguna.'}
          </p>
        </div>
        <Button
          disabled={busy !== null}
          onClick={() =>
            void run('backup', async () => {
              const { backupPath } = await posClient.createBackup();
              await onRefresh();
              onNotify(`Respaldo guardado en ${backupPath}`);
            })
          }
        >
          {busy === 'backup' ? 'Respaldando…' : 'Hacer una copia'}
        </Button>
      </Panel>

      <Panel className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-ink">Copia en la nube</h2>
            <p className="mt-1 max-w-lg text-sm text-ink-muted">
              La tienda vende igual sin internet. Cuando hay, sube una copia a Supabase cada minuto
              para verla desde otro lugar o recuperarla.
            </p>
          </div>
          {configured && (
            <Button variant="primary" disabled={busy !== null} onClick={() => void syncNow()}>
              {busy === 'sync' ? 'Subiendo…' : 'Subir ahora'}
            </Button>
          )}
        </div>

        {configured && (
          <p className="mt-4 font-bold text-ink">
            {health.pendingOutboxCount === 0
              ? 'Todo está arriba.'
              : `Faltan ${health.pendingOutboxCount} cambios por subir.`}
            {cloud?.lastSyncAt && (
              <span className="font-normal text-ink-muted">
                {' '}
                Última vez {formatWhen(cloud.lastSyncAt)}.
              </span>
            )}
          </p>
        )}
        {cloud?.lastSyncError && (
          <p className="mt-3 rounded-xl bg-chile-wash px-4 py-3 text-sm font-bold text-chile">
            {cloud.lastSyncError}
          </p>
        )}

        {editing ? (
          <CloudForm
            health={health}
            workerId={workerId}
            busy={busy}
            run={run}
            onSaved={async () => {
              await onRefresh();
              setEditing(false);
            }}
            onNotify={onNotify}
          />
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm text-ink-muted">
            <span className="min-w-0 break-all">
              {configured
                ? `${cloud?.supabaseUrl}, ${cloud?.email}`
                : 'Sin nube por ahora. Todo se guarda en esta computadora.'}
            </span>
            <Button onClick={() => setEditing(true)}>
              {configured ? 'Cambiar datos' : 'Conectar la nube'}
            </Button>
          </div>
        )}
      </Panel>
    </div>
  );
}

function CloudForm({
  health,
  workerId,
  busy,
  run,
  onSaved,
  onNotify,
}: {
  health: HealthStatusDto;
  workerId: string;
  busy: Task | null;
  run: (task: Task, action: () => Promise<void>) => Promise<void>;
  onSaved: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const cloud = health.cloudSync;
  const [url, setUrl] = useState(cloud?.supabaseUrl ?? '');
  const [key, setKey] = useState('');
  const [email, setEmail] = useState(cloud?.email ?? '');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void run('save', async () => {
      setProblem(null);
      await posClient.configureCloudSync({
        supabaseUrl: url.trim() || null,
        supabaseAnonKey: key.trim() || null,
        email: email.trim() || null,
        password: password || null,
        workerId,
        pin,
      });
      if (!url.trim()) {
        onNotify('Nube desconectada. Todo sigue guardado en esta computadora.');
        await onSaved();
        return;
      }
      const test = await posClient.testCloudConnection();
      if (!test.ok) {
        setProblem(test.message);
        return;
      }
      onNotify('Conectado. La copia ya se está subiendo.');
      await onSaved();
      void posClient.syncPendingOutbox().catch(() => undefined);
    });
  };

  return (
    <form onSubmit={save} className="mt-5 space-y-4 border-t border-line pt-5">
      <Field
        label="Dirección del proyecto"
        hint="En Supabase: Project Settings, Data API, Project URL."
      >
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://abcdefgh.supabase.co"
          className="field-control"
        />
      </Field>
      <Field
        label={
          cloud?.maskedApiKey ? `Llave pública (guardada: ${cloud.maskedApiKey})` : 'Llave pública'
        }
        hint="La que dice publishable (o anon). Nunca la secret ni service_role: esa abre toda la base de datos."
      >
        <input
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={cloud?.maskedApiKey ? 'Déjala vacía para no cambiarla' : ''}
          className="field-control"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Correo de la cuenta de la tienda"
          hint="La que creaste en Authentication, Users, y elegiste con npm run cloud:account."
        >
          <input
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field-control"
          />
        </Field>
        <Field label="Contraseña de esa cuenta">
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={cloud?.email ? 'Déjala vacía para no cambiarla' : ''}
            className="field-control"
          />
        </Field>
      </div>
      {problem && (
        <p className="rounded-xl bg-chile-wash px-4 py-3 text-sm font-bold text-chile">{problem}</p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="PIN del encargado">
          <PinInput value={pin} onChange={setPin} />
        </Field>
        <Button type="submit" variant="primary" disabled={busy !== null || !pin.trim()}>
          {busy === 'save' ? 'Probando…' : 'Guardar y probar'}
        </Button>
      </div>
    </form>
  );
}
