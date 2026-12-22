import React from 'react';
import type { AuditLogDto, WorkerDto } from '../../../application/types';
import { EmptyState, Panel } from '../../components/ui/controls';
import { formatDateTime } from '../../format-time';
import { describeAuditAction } from './audit-labels';

/** Everything that needed the manager's PIN, or tried to go without it. */
export function HistoryView({
  auditLogs,
  workers,
}: {
  auditLogs: AuditLogDto[];
  workers: WorkerDto[];
}): React.JSX.Element {
  const nameOf = (id: string | null) => workers.find((w) => w.id === id)?.name;
  return (
    <Panel className="mx-auto max-w-3xl">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-lg font-extrabold text-ink">Bitácora</h2>
        <p className="text-sm text-ink-muted">
          Cancelaciones, cambios de precio, ajustes e intentos con el PIN equivocado. No se puede
          borrar.
        </p>
      </div>
      {auditLogs.length === 0 ? (
        <EmptyState title="Todavía no hay nada anotado" />
      ) : (
        <ul>
          {auditLogs.map((log) => {
            const { label, denied } = describeAuditAction(log.action);
            const who = nameOf(log.workerId);
            return (
              <li
                key={log.id}
                className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-2.5 last:border-b-0"
              >
                <span className={`font-bold ${denied ? 'text-chile' : 'text-ink'}`}>
                  {label}
                  {who && <span className="font-normal text-ink-muted">, cuenta de {who}</span>}
                </span>
                <span className="shrink-0 text-[13px] text-ink-muted tabular-nums">
                  {formatDateTime(log.createdAt)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
