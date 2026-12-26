import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { CustomerDto, FiadoLedgerEntryDto, WorkerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { PageBar } from '../../components/layout/PageBar';
import { Button, EmptyState } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { CustomerDirectoryPanel } from './CustomerDirectoryPanel';
import { CustomerModal } from './CustomerModal';
import { CustomerStatementPanel } from './CustomerStatementPanel';

/** Who owes and how much, and writing down what they pay. */
export function FiadoPage({
  customers,
  workers,
  onRefresh,
  onNotify,
}: {
  customers: CustomerDto[];
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(() => {
    const topDebtor = [...customers].sort((a, b) => b.fiadoBalanceCents - a.fiadoBalanceCents)[0];
    return topDebtor?.id ?? '';
  });
  const [ledger, setLedger] = useState<FiadoLedgerEntryDto[]>([]);
  const [form, setForm] = useState<{ customer: CustomerDto | null } | null>(null);

  const totalOwed = customers.reduce((sum, c) => sum + Math.max(0, c.fiadoBalanceCents), 0);
  const selected = customers.find((c) => c.id === selectedCustomerId) ?? customers[0] ?? null;
  const selectedId = selected?.id ?? null;
  const selectedBalance = selected?.fiadoBalanceCents ?? 0;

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

  const newCustomer = () => setForm({ customer: null });

  return (
    <div className="flex h-full flex-col">
      <PageBar title="Fiado">
        {totalOwed > 0 && (
          <span className="mr-2 text-sm text-ink-muted">
            Te deben{' '}
            <span className="numerals ml-1 text-2xl font-bold text-mango">
              {formatMxn(totalOwed)}
            </span>
          </span>
        )}
        <Button variant="primary" onClick={newCustomer}>
          <Plus className="h-5 w-5" />
          Nuevo cliente
        </Button>
      </PageBar>

      {selected ? (
        <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(180px,35%)_minmax(0,1fr)] gap-4 overflow-hidden px-3 py-4 sm:px-6 lg:grid-cols-3 lg:grid-rows-1">
          <CustomerDirectoryPanel
            customers={customers}
            selectedCustomerId={selected.id}
            onSelectCustomer={setSelectedCustomerId}
            onOpenNewCustomer={newCustomer}
          />
          <CustomerStatementPanel
            key={selected.id}
            customer={selected}
            ledger={ledger}
            workerId={workers[0]?.id ?? ''}
            onEdit={() => setForm({ customer: selected })}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        </div>
      ) : (
        <EmptyState
          title="Todavía no hay clientes"
          action={<Button onClick={newCustomer}>Registrar el primero</Button>}
        >
          Registra a los restaurantes y clientes que compran a fiado.
        </EmptyState>
      )}

      {form && (
        <CustomerModal
          customer={form.customer}
          onSaved={async (id) => {
            await onRefresh();
            setSelectedCustomerId(id);
          }}
          onClose={() => setForm(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
