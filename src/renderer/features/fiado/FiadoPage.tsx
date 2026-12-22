import React, { useEffect, useState } from 'react';
import type { CustomerDto, FiadoLedgerEntryDto, WorkerDto } from '../../../application/types';
import { posClient } from '../../api';
import type { FiadoSubTab } from '../../components/layout/navigation-types';
import { Button, EmptyState, Field } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { CustomerDirectoryPanel } from './CustomerDirectoryPanel';
import { CustomerStatementPanel } from './CustomerStatementPanel';

interface FiadoPageProps {
  subTab: FiadoSubTab;
  onSelectSubTab: (tab: FiadoSubTab) => void;
  customers: CustomerDto[];
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

export function FiadoPage({
  subTab,
  onSelectSubTab,
  customers,
  workers,
  onRefresh,
  onNotify,
}: FiadoPageProps): React.JSX.Element {
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(() => {
    const topDebtor = [...customers].sort((a, b) => b.fiadoBalanceCents - a.fiadoBalanceCents)[0];
    return topDebtor?.id ?? '';
  });
  const [ledger, setLedger] = useState<FiadoLedgerEntryDto[]>([]);
  const [newName, setNewName] = useState<string>('');
  const [newPhone, setNewPhone] = useState<string>('');
  const [newWholesale, setNewWholesale] = useState<boolean>(false);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) ?? customers[0] ?? null;
  const selectedId = selectedCustomer?.id ?? null;
  const selectedBalance = selectedCustomer?.fiadoBalanceCents ?? 0;

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    void posClient
      .getCustomerLedger(selectedId)
      .then((rows) => {
        if (!cancelled) setLedger(rows);
      })
      .catch((err: unknown) => onNotify(errorMessage(err), 'error'));
    return () => {
      cancelled = true;
    };
  }, [selectedId, selectedBalance, onNotify]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const created = await posClient.upsertCustomer({
        name: newName.trim(),
        phone: newPhone.trim() || null,
        alwaysWholesale: newWholesale,
      });
      setNewName('');
      setNewPhone('');
      setNewWholesale(false);
      await onRefresh();
      setSelectedCustomerId(created.id);
      onSelectSubTab('accounts');
      onNotify(`${created.name} ya está en el directorio`);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  if (subTab === 'new_customer') {
    return (
      <div className="h-full overflow-y-auto px-3 py-5 sm:px-6">
        <form
          onSubmit={(e) => void handleCreateCustomer(e)}
          className="mx-auto max-w-xl rounded-2xl border border-line bg-surface p-5 sm:p-6"
        >
          <h2 className="text-xl font-extrabold text-ink">Nuevo cliente</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Para llevar su cuenta de fiado o darle precio de mayoreo a un restaurante.
          </p>
          <div className="mt-5 space-y-4">
            <Field label="Nombre o negocio">
              <input
                type="text"
                required
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Mariscos El Puerto, Don Roberto…"
                className="field-control font-bold"
              />
            </Field>
            <Field label="Teléfono o WhatsApp (opcional)">
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="449 123 4567"
                className="field-control"
              />
            </Field>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-hielo p-4 text-sm text-ink">
              <input
                type="checkbox"
                checked={newWholesale}
                onChange={(e) => setNewWholesale(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-cobalt"
              />
              <span>
                <strong>Siempre precio de mayoreo.</strong> Al elegirlo en una cuenta, la cuenta cambia
                a mayoreo sola.
              </span>
            </label>
          </div>
          <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="ghost" onClick={() => onSelectSubTab('accounts')}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={!newName.trim()}>
              Guardar cliente
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="grid h-full grid-cols-1 gap-4 overflow-hidden px-3 py-5 sm:px-6 lg:grid-cols-3">
      {customers.length === 0 ? (
        <div className="lg:col-span-3">
          <EmptyState
            title="Todavía no hay clientes"
            action={
              <Button variant="primary" onClick={() => onSelectSubTab('new_customer')}>
                Registrar el primero
              </Button>
            }
          >
            Registra a los restaurantes y clientes que compran a fiado.
          </EmptyState>
        </div>
      ) : (
        <>
          <CustomerDirectoryPanel
            customers={customers}
            selectedCustomerId={selectedCustomer?.id ?? ''}
            onSelectCustomer={setSelectedCustomerId}
            onOpenNewCustomer={() => onSelectSubTab('new_customer')}
          />
          {selectedCustomer && (
            <CustomerStatementPanel
              customer={selectedCustomer}
              ledger={ledger}
              workers={workers}
              onRefreshLedger={onRefresh}
              onNotify={onNotify}
            />
          )}
        </>
      )}
    </div>
  );
}
