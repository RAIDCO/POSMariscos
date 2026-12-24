import React, { useState } from 'react';
import type { HealthStatusDto } from '../../../application/types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, Panel } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { formatWhen } from '../../format-time';
import { Trouble } from './DeviceCard';

type Task = 'save' | 'sync';

export function CloudView({
  pin,
  health,
  workerId,
  onRefresh,
  onNotify,
}: {
  pin: string;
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
      <Panel className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-ink">Copia en internet</h2>
            <p className="mt-1 max-w-lg text-sm text-ink-muted">
              La tienda vende igual sin internet. Cuando hay, sube una copia cada minuto para verla
              desde otro lugar o recuperarla.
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
            pin={pin}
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
                ? `Con la cuenta ${cloud?.email}`
                : 'Todavía no está conectada. Todo se guarda en esta computadora.'}
            </span>
            <Button onClick={() => setEditing(true)}>
              {configured ? 'Cambiar de cuenta' : 'Conectar'}
            </Button>
          </div>
        )}
      </Panel>
    </div>
  );
}

function CloudForm({
  pin,
  health,
  workerId,
  busy,
  run,
  onSaved,
  onNotify,
}: {
  pin: string;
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
        onNotify('Ya no se sube nada a internet. Todo sigue guardado en esta computadora.');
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

  const project = (
    <>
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
    </>
  );
  // The installer brings the address and the key, so usually only the account is missing.
  const hasProject = Boolean(cloud?.supabaseUrl && cloud.maskedApiKey);

  return (
    <form onSubmit={save} className="mt-5 space-y-4 border-t border-line pt-5">
      {!hasProject && project}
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
      <Button type="submit" variant="primary" disabled={busy !== null}>
        {busy === 'save' ? 'Probando…' : 'Guardar y probar'}
      </Button>
      {hasProject && (
        <Trouble title="Cambiar de proyecto de Supabase">
          <div className="space-y-4">{project}</div>
        </Trouble>
      )}
    </form>
  );
}
