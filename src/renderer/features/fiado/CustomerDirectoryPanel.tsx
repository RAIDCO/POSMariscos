import React, { useState } from 'react';
import type { CustomerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';

interface CustomerDirectoryPanelProps {
  customers: CustomerDto[];
  selectedCustomerId: string;
  onSelectCustomer: (customerId: string) => void;
  onOpenNewCustomer: () => void;
}

export function CustomerDirectoryPanel({
  customers,
  selectedCustomerId,
  onSelectCustomer,
  onOpenNewCustomer,
}: CustomerDirectoryPanelProps): React.JSX.Element {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = [...customers]
    .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone ?? '').includes(q))
    .sort((a, b) => b.fiadoBalanceCents - a.fiadoBalanceCents || a.name.localeCompare(b.name));

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="border-b border-line p-3">
        <input
          type="search"
          aria-label="Buscar cliente"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar cliente o teléfono"
          className="field-control"
        />
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {shown.map((c) => {
          const selected = selectedCustomerId === c.id;
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-current={selected ? 'true' : undefined}
                onClick={() => onSelectCustomer(c.id)}
                className={`relative flex w-full items-center justify-between gap-3 border-b border-line px-4 py-3 text-left transition-colors ${
                  selected ? 'bg-cobalt-wash' : 'hover:bg-hielo'
                }`}
              >
                {selected && (
                  <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-cobalt" />
                )}
                <span className="min-w-0">
                  <span
                    className={`block truncate font-bold ${selected ? 'text-cobalt' : 'text-ink'}`}
                  >
                    {c.name}
                  </span>
                  <span className="block text-[13px] text-ink-muted">
                    {c.phone ?? 'Sin teléfono'}
                    {c.alwaysWholesale && <span className="ml-2 font-bold text-ink">Mayoreo</span>}
                  </span>
                </span>
                {c.fiadoBalanceCents > 0 ? (
                  <span className="numerals shrink-0 text-2xl font-bold text-mango">
                    {formatMxn(c.fiadoBalanceCents)}
                  </span>
                ) : (
                  <span className="shrink-0 text-[13px] font-bold text-ink-faint">
                    {c.fiadoBalanceCents < 0
                      ? `${formatMxn(-c.fiadoBalanceCents)} a favor`
                      : 'Al corriente'}
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-ink-muted">
            Nadie coincide con "{query}".{' '}
            <button
              type="button"
              onClick={onOpenNewCustomer}
              className="font-bold text-cobalt underline"
            >
              Registrar cliente nuevo
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}
