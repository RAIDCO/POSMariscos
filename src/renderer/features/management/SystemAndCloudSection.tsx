import React, { useState } from 'react';
import type { AuditLogDto, HealthStatusDto, WorkerDto } from '../../../application/types';
import { posClient } from '../../api';
import { Badge } from '../../components/ui/Badge';
import { Button, Field } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { formatDateTime } from '../../format-time';
import { describeAuditAction } from './audit-labels';

interface SystemAndAuditSectionProps {
  health: HealthStatusDto;
  auditLogs: AuditLogDto[];
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

export function SystemAndAuditSection({
  health,
  auditLogs,
  workers,
  onRefresh,
  onNotify,
}: SystemAndAuditSectionProps): React.JSX.Element {
  const cloud = health.cloudSync;
  const [url, setUrl] = useState<string>(cloud?.supabaseUrl ?? '');
  const [key, setKey] = useState<string>('');
  const [cloudPin, setCloudPin] = useState<string>('');
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<'test' | 'sync' | 'backup' | null>(null);
  const [pinCurrent, setPinCurrent] = useState('');
  const [pinNew, setPinNew] = useState('');
  const [pinRepeat, setPinRepeat] = useState('');

  const act = async (kind: 'test' | 'sync' | 'backup', fn: () => Promise<void>) => {
    setBusy(kind);
    try {
      await fn();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await posClient.configureCloudSync({
        supabaseUrl: url.trim() || null,
        supabaseAnonKey: key.trim() || null,
        workerId: workers[0]?.id ?? 'worker',
        pin: cloudPin,
      });
      setKey('');
      setCloudPin('');
      await onRefresh();
      onNotify('Datos de la nube guardados');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinNew !== pinRepeat) {
      onNotify('El PIN nuevo no coincide en los dos campos.', 'error');
      return;
    }
    try {
      const ok = await posClient.changeManagerPin(pinCurrent, pinNew);
      if (!ok) {
        onNotify('El PIN actual no es correcto.', 'error');
        return;
      }
      setPinCurrent('');
      setPinNew('');
      setPinRepeat('');
      onNotify('PIN del encargado cambiado');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-ink">Respaldo en la nube</h2>
            <Badge tone={cloud?.configured ? 'success' : 'neutral'}>
              {cloud?.configured ? 'Conectada a Supabase' : 'Sin configurar'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            El punto de venta funciona sin internet. La nube solo guarda una copia para el dueño.
          </p>

          <dl className="mt-4 grid grid-cols-3 border-y border-line py-3 text-sm">
            <div>
              <dt className="text-ink-muted">Por subir</dt>
              <dd className={`numerals text-3xl font-bold ${health.pendingOutboxCount > 0 ? 'text-mango' : 'text-ink'}`}>
                {health.pendingOutboxCount}
              </dd>
            </div>
            <div className="border-l border-line pl-4">
              <dt className="text-ink-muted">Ya subidos</dt>
              <dd className="numerals text-3xl font-bold text-ink">{health.syncedOutboxCount}</dd>
            </div>
            <div className="border-l border-line pl-4">
              <dt className="text-ink-muted">Último respaldo local</dt>
              <dd className="mt-1 font-bold text-ink">
                {health.lastBackupAt ? formatDateTime(health.lastBackupAt) : 'Nunca'}
              </dd>
            </div>
          </dl>
          {cloud?.lastSyncError && (
            <p className="mt-3 rounded-lg bg-chile-wash px-3 py-2 text-sm text-chile">
              Último intento falló: {cloud.lastSyncError}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={busy !== null}
              onClick={() =>
                void act('sync', async () => {
                  const res = await posClient.syncPendingOutbox();
                  await onRefresh();
                  if (res.error) {
                    onNotify(`No se pudo subir a la nube (${res.error}). Se reintenta en el próximo envío.`, 'error');
                  } else if (res.mode === 'local_replica') {
                    onNotify(`Nube sin configurar: ${res.syncedCount} movimientos quedaron guardados solo en esta computadora.`);
                  } else {
                    onNotify(`${res.syncedCount} movimientos subidos a la nube`);
                  }
                })
              }
            >
              {busy === 'sync' ? 'Subiendo…' : 'Subir ahora'}
            </Button>
            <Button
              disabled={busy !== null}
              onClick={() =>
                void act('backup', async () => {
                  const res = await posClient.createBackup();
                  await onRefresh();
                  onNotify(`Respaldo guardado en ${res.backupPath}`);
                })
              }
            >
              {busy === 'backup' ? 'Respaldando…' : 'Respaldar en esta computadora'}
            </Button>
          </div>

          <form onSubmit={(e) => void handleSaveCloud(e)} className="mt-5 space-y-3 border-t border-line pt-4">
            <Field label="Dirección del proyecto Supabase" hint="Antes, corre docs/SUPABASE-SCHEMA.sql en el proyecto.">
              <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://tu-proyecto.supabase.co" className="field-control" />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_9rem]">
              <Field label={cloud?.maskedApiKey ? `Llave (actual ${cloud.maskedApiKey})` : 'Llave anon de Supabase'}>
                <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} className="field-control" />
              </Field>
              <Field label="PIN del encargado">
                <input type="password" inputMode="numeric" autoComplete="off" required value={cloudPin} onChange={(e) => setCloudPin(e.target.value)} className="field-control tracking-[0.3em]" />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                disabled={busy !== null}
                onClick={() =>
                  void act('test', async () => {
                    const res = await posClient.testCloudConnection();
                    setTestMsg(res.message);
                  })
                }
              >
                {busy === 'test' ? 'Probando…' : 'Probar conexión'}
              </Button>
              <Button type="submit" variant="secondary">
                Guardar datos de la nube
              </Button>
            </div>
            {testMsg && <p className="rounded-lg bg-hielo px-3 py-2 text-sm text-ink">{testMsg}</p>}
          </form>
        </section>

        <form onSubmit={(e) => void handleChangePin(e)} className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-base font-extrabold text-ink">PIN del encargado</h2>
          <p className="mt-1 text-sm text-ink-muted">Si todavía es el PIN de fábrica, cámbialo hoy.</p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: 'PIN actual', value: pinCurrent, set: setPinCurrent },
              { label: 'PIN nuevo (4 a 8 números)', value: pinNew, set: setPinNew },
              { label: 'Repite el nuevo', value: pinRepeat, set: setPinRepeat },
            ].map((f) => (
              <Field key={f.label} label={f.label}>
                <input type="password" inputMode="numeric" autoComplete="off" required value={f.value} onChange={(e) => f.set(e.target.value)} className="field-control tracking-[0.3em]" />
              </Field>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <Button type="submit" variant="secondary" disabled={!/^\d{4,8}$/.test(pinNew) || pinNew !== pinRepeat}>
              Cambiar PIN
            </Button>
          </div>
        </form>
      </div>

      <section className="flex max-h-[calc(100vh-11rem)] min-h-80 flex-col overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-base font-extrabold text-ink">Bitácora</h2>
          <p className="text-sm text-ink-muted">Cancelaciones, precios especiales, ajustes e intentos de PIN. No se puede borrar.</p>
        </div>
        {auditLogs.length === 0 && (
          <p className="px-5 py-8 text-center text-sm text-ink-muted">Todavía no hay movimientos protegidos.</p>
        )}
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {auditLogs.map((log) => {
            const { label, denied } = describeAuditAction(log.action);
            return (
              <li key={log.id} className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-2.5 text-sm">
                <span className={`font-bold ${denied ? 'text-chile' : 'text-ink'}`}>{label}</span>
                <span className="shrink-0 text-[13px] text-ink-muted">{formatDateTime(log.createdAt)}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
