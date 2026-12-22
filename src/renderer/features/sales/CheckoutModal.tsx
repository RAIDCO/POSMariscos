import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { formatSaleTicketText } from '../../../application/ticket-format';
import type { CartDto, SaleDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import type { PaymentLine } from '../../../domain/pricing';
import type { PrinterStatus } from '../../components/hardware/HardwareContext';
import { Button, Field, SegmentedControl } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { evaluateCheckout, type CheckoutInputs, type PaymentMode } from './checkout-payments';

const BILLS = [50, 100, 200, 500, 1000];

export function CheckoutModal({
  cart,
  printerStatus,
  onConfirm,
  onClose,
}: {
  cart: CartDto;
  printerStatus: PrinterStatus;
  onConfirm: (payments: PaymentLine[], printTicket: boolean, changeCents: number) => Promise<void>;
  onClose: () => void;
}): React.JSX.Element {
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [printTicket, setPrintTicket] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [inputs, setInputs] = useState<CheckoutInputs>({
    cashTendered: '',
    mixedCash: '',
    mixedTransfer: '',
    mixedFiado: '',
  });
  const set = (key: keyof CheckoutInputs) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setInputs((prev) => ({ ...prev, [key]: e.target.value }));

  const evaluation = evaluateCheckout(mode, cart.totalCents, Boolean(cart.customerId), inputs);
  const itemCount = cart.items.length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluation.ok || submitting) return;
    setSubmitting(true);
    void onConfirm(evaluation.payments, printTicket, evaluation.changeCents).finally(() =>
      setSubmitting(false),
    );
  };

  return (
    <Modal title={`Cobrar cuenta de ${cart.workerName}`} onClose={onClose} maxWidthClass="max-w-lg">
      <form onSubmit={handleSubmit}>
        <div className="flex items-end justify-between gap-3 border-b border-line pb-4">
          <div>
            <div className="text-sm font-bold text-ink-muted">Total a cobrar</div>
            <div className="numerals text-[64px] font-extrabold text-ink">{formatMxn(cart.totalCents)}</div>
          </div>
          <div className="pb-2 text-right text-sm text-ink-muted">
            {cart.priceList === 'wholesale' ? 'Mayoreo' : 'Menudeo'}
            <br />
            {itemCount} {itemCount === 1 ? 'producto' : 'productos'}
            {cart.customerName && (
              <>
                <br />
                {cart.customerName}
              </>
            )}
          </div>
        </div>

        <SegmentedControl<PaymentMode>
          label="Forma de pago"
          value={mode}
          onChange={setMode}
          className="mt-4 flex w-full flex-wrap"
          options={[
            { value: 'cash', label: 'Efectivo' },
            { value: 'transfer', label: 'Transferencia' },
            { value: 'card', label: 'Tarjeta' },
            { value: 'fiado', label: 'Fiado' },
            { value: 'mixed', label: 'Mixto' },
          ]}
        />

        <div className="mt-4 min-h-[148px]">
          {mode === 'cash' && (
            <div className="space-y-3">
              <Field label="¿Cuánto te dieron?" hint="Vacío significa pago exacto.">
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  value={inputs.cashTendered}
                  onChange={set('cashTendered')}
                  placeholder={(cart.totalCents / 100).toFixed(2)}
                  className="field-control numerals text-3xl font-bold"
                />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {BILLS.filter((b) => b * 100 >= cart.totalCents || b === 1000).map((bill) => (
                  <Button
                    key={bill}
                    size="sm"
                    variant="secondary"
                    onClick={() => setInputs((p) => ({ ...p, cashTendered: String(bill) }))}
                  >
                    ${bill.toLocaleString('es-MX')}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {mode === 'transfer' && (
            <p className="rounded-xl bg-hielo p-4 text-sm text-ink">
              Confirma en el celular que llegó la transferencia por{' '}
              <strong>{formatMxn(cart.totalCents)}</strong> antes de cobrar.
            </p>
          )}

          {mode === 'card' && (
            <p className="rounded-xl bg-hielo p-4 text-sm text-ink">
              Cobra <strong>{formatMxn(cart.totalCents)}</strong> en la terminal (Mercado Pago /
              tarjeta) y confirma aquí cuando salga aprobado.
            </p>
          )}

          {mode === 'fiado' && (
            <p className="rounded-xl bg-hielo p-4 text-sm text-ink">
              {cart.customerId ? (
                <>
                  Se anota <strong>{formatMxn(cart.totalCents)}</strong> a la cuenta de{' '}
                  <strong>{cart.customerName}</strong>.
                </>
              ) : (
                'Para anotar a fiado, primero elige al cliente en la cuenta.'
              )}
            </p>
          )}

          {mode === 'mixed' && (
            <div className="grid grid-cols-3 gap-2">
              <Field label="Efectivo">
                <input type="text" inputMode="decimal" autoFocus value={inputs.mixedCash} onChange={set('mixedCash')} placeholder="0" className="field-control font-bold" />
              </Field>
              <Field label="Transferencia">
                <input type="text" inputMode="decimal" value={inputs.mixedTransfer} onChange={set('mixedTransfer')} placeholder="0" className="field-control font-bold" />
              </Field>
              <Field label="Fiado">
                <input type="text" inputMode="decimal" value={inputs.mixedFiado} onChange={set('mixedFiado')} placeholder="0" className="field-control font-bold" />
              </Field>
            </div>
          )}

          <div
            className={`mt-4 flex items-baseline justify-between rounded-xl px-4 py-3 ${
              evaluation.ok ? 'bg-limon-wash text-limon' : 'bg-chile-wash text-chile'
            }`}
          >
            {evaluation.ok ? (
              <>
                <span className="text-sm font-bold">{mode === 'cash' ? 'Cambio' : 'Listo para cobrar'}</span>
                {mode === 'cash' && (
                  <span className="numerals text-4xl font-extrabold">{formatMxn(evaluation.changeCents)}</span>
                )}
              </>
            ) : (
              <span className="text-sm font-bold">{evaluation.reason}</span>
            )}
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={printTicket}
            onChange={(e) => setPrintTicket(e.target.checked)}
            className="h-4 w-4 accent-cobalt"
          />
          <Printer className="h-4 w-4 text-ink-muted" />
          Imprimir ticket
          {printerStatus !== 'ready' && (
            <span className="text-ink-faint">(no hay impresora conectada)</span>
          )}
        </label>

        <ModalActions>
          <Button variant="ghost" onClick={onClose}>
            Volver
          </Button>
          <Button type="submit" variant="money" size="lg" disabled={!evaluation.ok || submitting}>
            {submitting ? 'Guardando…' : `Confirmar venta de ${formatMxn(cart.totalCents)}`}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}

export function SaleReceiptModal({
  sale,
  changeCents,
  printNote,
  onCopyWhatsApp,
  onClose,
}: {
  sale: SaleDto;
  changeCents: number;
  printNote: string | null;
  onCopyWhatsApp: () => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Modal title={`Venta ${sale.folio} cobrada`} subtitle={`Atendió ${sale.workerName}`} onClose={onClose}>
      {changeCents > 0 && (
        <div className="mb-4 flex items-baseline justify-between rounded-xl bg-limon-wash px-4 py-3 text-limon">
          <span className="text-sm font-bold">Entrega de cambio</span>
          <span className="numerals text-4xl font-extrabold">{formatMxn(changeCents)}</span>
        </div>
      )}
      <pre className="max-h-72 overflow-y-auto rounded-xl border border-line bg-hielo p-4 font-mono text-[13px] leading-snug text-ink">
        {formatSaleTicketText(sale)}
      </pre>
      {printNote && <p className="mt-3 text-sm font-bold text-mango">{printNote}</p>}
      <ModalActions>
        <Button onClick={onCopyWhatsApp}>Copiar para WhatsApp</Button>
        <Button variant="primary" autoFocus onClick={onClose}>
          Siguiente cliente
        </Button>
      </ModalActions>
    </Modal>
  );
}
