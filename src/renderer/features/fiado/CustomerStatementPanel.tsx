import React, { useState } from 'react';
import type { CustomerDto, FiadoLedgerEntryDto, WorkerDto } from '../../../application/types';
import { formatMxn, formatQty, parsePesosToCents } from '../../../domain/format';
import { posClient } from '../../api';
import { Button, Field, PinInput, SegmentedControl } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { formatDateTime } from '../../format-time';

interface CustomerStatementPanelProps {
  customer: CustomerDto;
  ledger: FiadoLedgerEntryDto[];
  onEdit: () => void;
  workers: WorkerDto[];
  onRefreshLedger: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

const KIND_LABEL: Record<FiadoLedgerEntryDto['kind'], string> = {
  charge: 'Compra a fiado',
  payment: 'Abono',
  adjustment: 'Ajuste o cancelación',
};

export function CustomerStatementPanel({
  customer,
  ledger,
  onEdit,
  workers,
  onRefreshLedger,
  onNotify,
}: CustomerStatementPanelProps): React.JSX.Element {
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<'cash' | 'transfer'>('cash');
  const [showAdjust, setShowAdjust] = useState(false);
  const [adjDelta, setAdjDelta] = useState<string>('');
  const [adjReason, setAdjReason] = useState<string>('');
  const [adjPin, setAdjPin] = useState<string>('');
  const owes = customer.fiadoBalanceCents > 0;

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cents = parsePesosToCents(payAmount.replace(/[$,]/g, ''));
      await posClient.recordFiadoPayment(customer.id, cents, payMethod);
      setPayAmount('');
      await onRefreshLedger();
      onNotify(`Abono de ${formatMxn(cents)} registrado para ${customer.name}`);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const raw = adjDelta.trim();
      const negative = raw.startsWith('-');
      const cents =
        parsePesosToCents(raw.replace(/^[+-]/, '').replace(/[$,]/g, '')) * (negative ? -1 : 1);
      await posClient.adjustFiadoBalance(
        customer.id,
        cents,
        adjReason.trim() || 'Ajuste manual',
        workers[0]?.id ?? 'worker',
        adjPin,
      );
      setAdjDelta('');
      setAdjReason('');
      setAdjPin('');
      setShowAdjust(false);
      await onRefreshLedger();
      onNotify('Saldo ajustado');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <div className="flex min-h-0 flex-col gap-4 overflow-y-auto lg:col-span-2">
      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-ink">{customer.name}</h2>
            <p className="text-sm text-ink-muted">
              {customer.phone ?? 'Sin teléfono'}
              {customer.alwaysWholesale && ', precio de mayoreo siempre'}
            </p>
            <Button size="sm" variant="ghost" className="mt-1 -ml-2.5" onClick={onEdit}>
              Cambiar datos
            </Button>
          </div>
          <div className="text-right">
            <div className="text-sm font-bold text-ink-muted">
              {owes ? 'Debe' : customer.fiadoBalanceCents < 0 ? 'Tiene a favor' : 'Saldo'}
            </div>
            <div
              className={`numerals text-6xl font-extrabold ${owes ? 'text-mango' : 'text-limon'}`}
            >
              {formatMxn(Math.abs(customer.fiadoBalanceCents))}
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => void handlePayment(e)}
          className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4"
        >
          <Field label="Abono" className="w-44">
            <input
              type="text"
              inputMode="decimal"
              required
              disabled={!owes}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder="0.00"
              className="field-control numerals text-2xl font-bold"
            />
          </Field>
          <SegmentedControl<'cash' | 'transfer'>
            label="Forma de pago del abono"
            value={payMethod}
            onChange={setPayMethod}
            options={[
              { value: 'cash', label: 'Efectivo' },
              { value: 'transfer', label: 'Transferencia' },
            ]}
          />
          <Button
            disabled={!owes}
            onClick={() => setPayAmount((customer.fiadoBalanceCents / 100).toFixed(2))}
          >
            Paga todo
          </Button>
          <Button
            type="submit"
            variant="money"
            disabled={!owes || payAmount.trim() === ''}
            className="ml-auto"
          >
            Registrar abono
          </Button>
        </form>
      </section>

      <section className="min-h-0 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h3 className="font-extrabold text-ink">Movimientos</h3>
          <Button size="sm" variant="ghost" onClick={() => setShowAdjust((v) => !v)}>
            {showAdjust ? 'Cerrar' : 'Corregir saldo'}
          </Button>
        </div>

        {showAdjust && (
          <form
            onSubmit={(e) => void handleAdjust(e)}
            className="flex flex-wrap items-end gap-3 border-b border-line bg-hielo px-5 py-4"
          >
            <Field label="Monto" hint="Usa - para descontar." className="w-36">
              <input
                type="text"
                required
                value={adjDelta}
                onChange={(e) => setAdjDelta(e.target.value)}
                placeholder="-50.00"
                className="field-control"
              />
            </Field>
            <Field label="Motivo" className="min-w-48 flex-1">
              <input
                type="text"
                required
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Descuento acordado"
                className="field-control"
              />
            </Field>
            <Field label="PIN del encargado" className="w-32">
              <PinInput value={adjPin} onChange={setAdjPin} required />
            </Field>
            <Button type="submit" variant="primary">
              Ajustar
            </Button>
          </form>
        )}

        {ledger.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ink-muted">
            {customer.name} todavía no tiene compras a fiado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Movimiento</th>
                  <th>Pago</th>
                  <th className="num">Importe</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap text-ink-muted">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="text-ink">
                      <span className="font-bold">{KIND_LABEL[entry.kind]}</span>
                      {entry.kind === 'charge' && entry.items.length > 0 && (
                        <span className="block text-[13px] text-ink-muted">
                          {entry.items
                            .map((i) => `${i.productName} ${formatQty(i.qtyMilli, i.baseUnit)}`)
                            .join(', ')}
                        </span>
                      )}
                    </td>
                    <td className="text-ink-muted">
                      {entry.method === 'cash'
                        ? 'Efectivo'
                        : entry.method === 'transfer'
                          ? 'Transferencia'
                          : ''}
                    </td>
                    <td
                      className={`num numerals text-xl font-bold ${entry.amountCents > 0 ? 'text-mango' : 'text-limon'}`}
                    >
                      {entry.amountCents > 0 ? '+' : ''}
                      {formatMxn(entry.amountCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
