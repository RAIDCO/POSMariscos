import React, { useEffect, useState } from 'react';
import type { CustomerDto, FiadoLedgerEntryDto, WorkerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { FiadoSubTab, Notify } from '../../components/layout/navigation-types';
import { SectionBar } from '../../components/layout/SectionBar';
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
  onNotify: Notify;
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
  const [editing, setEditing] = useState<CustomerDto | null>(null);

  const openForm = (customer: CustomerDto | null) => {
    setEditing(customer);
    setNewName(customer?.name ?? '');
    setNewPhone(customer?.phone ?? '');
    setNewWholesale(customer?.alwaysWholesale ?? false);
    onSelectSubTab('customer');
  };

  const totalOwed = customers.reduce((sum, c) => sum + Math.max(0, c.fiadoBalanceCents), 0);
  const selectedCustomer =
    customers.find((c) => c.id === selectedCustomerId) ?? customers[0] ?? null;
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

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const saved = await posClient.upsertCustomer({
        ...(editing ? { id: editing.id } : {}),
        name: newName.trim(),
        phone: newPhone.trim() || null,
        alwaysWholesale: newWholesale,
      });
      await onRefresh();
      setSelectedCustomerId(saved.id);
      onSelectSubTab('accounts');
      onNotify(editing ? `Datos de ${saved.name} guardados` : `${saved.name} ya está en la lista`);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  const bar = (
    <SectionBar<FiadoSubTab>
      tabs={[{ id: 'accounts', label: 'Clientes', count: customers.length }]}
      active={subTab}
      onSelect={onSelectSubTab}
    >
      {totalOwed > 0 && (
        <span className="mr-2 text-sm text-ink-muted">
          Te deben{' '}
          <span className="numerals ml-1 text-2xl font-bold text-mango">
            {formatMxn(totalOwed)}
          </span>
        </span>
      )}
      <Button
        variant={subTab === 'customer' && !editing ? 'primary' : 'secondary'}
        onClick={() => openForm(null)}
      >
        Nuevo cliente
      </Button>
    </SectionBar>
  );

  if (subTab === 'customer') {
    return (
      <div className="flex h-full flex-col">
        {bar}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
          <form
            onSubmit={(e) => void handleSaveCustomer(e)}
            className="mx-auto max-w-xl rounded-2xl border border-line bg-surface p-5 sm:p-6"
          >
            <h2 className="text-xl font-extrabold text-ink">
              {editing ? `Datos de ${editing.name}` : 'Nuevo cliente'}
            </h2>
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
                  <strong>Siempre precio de mayoreo.</strong> Al elegirlo en una cuenta, la cuenta
                  cambia a mayoreo sola.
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
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {bar}
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(180px,35%)_minmax(0,1fr)] gap-4 overflow-hidden px-3 py-5 sm:px-6 lg:grid-cols-3 lg:grid-rows-1">
        {customers.length === 0 ? (
          <div className="lg:col-span-3">
            <EmptyState
              title="Todavía no hay clientes"
              action={
                <Button variant="primary" onClick={() => openForm(null)}>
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
              onOpenNewCustomer={() => openForm(null)}
            />
            {selectedCustomer && (
              <CustomerStatementPanel
                customer={selectedCustomer}
                ledger={ledger}
                workers={workers}
                onEdit={() => openForm(selectedCustomer)}
                onRefreshLedger={onRefresh}
                onNotify={onNotify}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
