import React, { useState } from 'react';
import { Banknote, CreditCard, NotebookPen, Smartphone, SquareSplitHorizontal } from 'lucide-react';
import type { CartDto, CustomerDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import type { PaymentLine } from '../../../domain/pricing';
import type { PrinterStatus } from '../../components/hardware/HardwareContext';
import { Button, Field } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { NumPad } from '../../components/ui/NumPad';
import {
  type CheckoutInputs,
  evaluateCheckout,
  type MixedField,
  missingFor,
  type PaymentMode,
  suggestCash,
} from './checkout-payments';

const MODES: {
  id: PaymentMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'cash', label: 'Efectivo', icon: Banknote },
  { id: 'transfer', label: 'Transferencia', icon: Smartphone },
  { id: 'card', label: 'Tarjeta', icon: CreditCard },
  { id: 'fiado', label: 'Fiado', icon: NotebookPen },
  { id: 'mixed', label: 'Mixto', icon: SquareSplitHorizontal },
];

const MIXED_FIELDS: { key: MixedField; label: string }[] = [
  { key: 'mixedCash', label: 'Efectivo' },
  { key: 'mixedTransfer', label: 'Transferencia' },
  { key: 'mixedCard', label: 'Tarjeta' },
  { key: 'mixedFiado', label: 'Fiado' },
];

export function CheckoutModal({
  cart,
  customers,
  printerStatus,
  cashOpen,
  onSelectCustomer,
  onConfirm,
  onClose,
}: {
  cart: CartDto;
  customers: CustomerDto[];
  printerStatus: PrinterStatus;
  cashOpen: boolean;
  onSelectCustomer: (customerId: string) => void;
  onConfirm: (payments: PaymentLine[], printTicket: boolean, changeCents: number) => Promise<void>;
  onClose: () => void;
}): React.JSX.Element {
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [printTicket, setPrintTicket] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [activeField, setActiveField] = useState<keyof CheckoutInputs>('cashTendered');
  const [fresh, setFresh] = useState(true);
  const [inputs, setInputs] = useState<CheckoutInputs>({
    cashTendered: '',
    mixedCash: '',
    mixedTransfer: '',
    mixedCard: '',
    mixedFiado: '',
  });

  const set = (key: keyof CheckoutInputs, value: string) => {
    setInputs((prev) => ({ ...prev, [key]: value }));
    setFresh(false);
  };
  const chooseMode = (next: PaymentMode) => {
    setMode(next);
    setActiveField(next === 'mixed' ? 'mixedCash' : 'cashTendered');
    setFresh(true);
  };

  const evaluation = evaluateCheckout(mode, cart.totalCents, Boolean(cart.customerId), inputs);
  const usesCustomer = mode === 'fiado' || mode === 'mixed';
  const missing =
    mode === 'mixed' && activeField !== 'cashTendered'
      ? missingFor(activeField, cart.totalCents, inputs)
      : null;
  const showPad = mode === 'cash' || mode === 'mixed';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluation.ok || submitting) return;
    setSubmitting(true);
    void onConfirm(evaluation.payments, printTicket, evaluation.changeCents).finally(() =>
      setSubmitting(false),
    );
  };

  return (
    <Modal
      title={`Cobrar la cuenta de ${cart.workerName}`}
      onClose={onClose}
      maxWidthClass="max-w-[760px]"
    >
      <form onSubmit={submit}>
        <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Forma de pago">
          {MODES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={mode === id}
              onClick={() => chooseMode(id)}
              className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-2 text-[12px] font-bold transition-colors sm:text-sm ${
                mode === id
                  ? 'border-cobalt bg-cobalt-wash text-cobalt'
                  : 'border-line text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-full truncate px-0.5">{label}</span>
            </button>
          ))}
        </div>

        <div className={`mt-5 grid gap-5 ${showPad ? 'sm:grid-cols-[minmax(0,1fr)_228px]' : ''}`}>
          <div className="min-w-0 space-y-4">
            <div>
              <div className="text-sm font-bold text-ink-muted">
                Total{cart.customerName ? ` de ${cart.customerName}` : ''}
                {cart.priceList === 'wholesale' && ', mayoreo'}
              </div>
              <div className="numerals text-[64px] font-extrabold text-ink">
                {formatMxn(cart.totalCents)}
              </div>
            </div>

            {mode === 'cash' && (
              <>
                <Field label="¿Con cuánto pagan?" hint="Déjalo vacío si pagan justo.">
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    value={inputs.cashTendered}
                    onChange={(e) => set('cashTendered', e.target.value)}
                    placeholder={(cart.totalCents / 100).toFixed(2)}
                    className="field-control numerals text-3xl font-bold"
                  />
                </Field>
                <div className="flex flex-wrap gap-1.5">
                  <Button className="px-5 text-base" onClick={() => set('cashTendered', '')}>
                    Exacto
                  </Button>
                  {suggestCash(cart.totalCents).map((cents) => (
                    <Button
                      key={cents}
                      className="text-base"
                      onClick={() => {
                        set('cashTendered', String(cents / 100));
                        setFresh(true);
                      }}
                    >
                      ${(cents / 100).toLocaleString('es-MX')}
                    </Button>
                  ))}
                </div>
              </>
            )}

            {mode === 'transfer' && (
              <p className="text-ink">
                Revisa en el celular que ya llegó la transferencia y confirma.
              </p>
            )}
            {mode === 'card' && (
              <p className="text-ink">Cobra en la terminal y confirma cuando salga aprobado.</p>
            )}
            {mode === 'mixed' && (
              <div className="grid grid-cols-2 gap-2">
                {MIXED_FIELDS.map(({ key, label }, i) => (
                  <Field key={key} label={label}>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoFocus={i === 0}
                      value={inputs[key]}
                      onFocus={() => {
                        setActiveField(key);
                        setFresh(true);
                      }}
                      onChange={(e) => set(key, e.target.value)}
                      placeholder="0"
                      className={`field-control numerals text-2xl font-bold ${activeField === key ? 'border-cobalt' : ''}`}
                    />
                  </Field>
                ))}
                <Button
                  variant="quiet"
                  className="col-span-2"
                  disabled={missing === null}
                  onClick={() => {
                    if (missing === null) return;
                    set(activeField, (missing / 100).toFixed(2));
                    setFresh(true);
                  }}
                >
                  {missing === null
                    ? 'Toca dónde va el resto'
                    : `Poner ${formatMxn(missing)} en ${MIXED_FIELDS.find((f) => f.key === activeField)?.label.toLowerCase()}`}
                </Button>
              </div>
            )}

            {usesCustomer && (
              <Field
                label={
                  mode === 'fiado' ? '¿A quién se lo anotas?' : 'Cliente, si una parte va a fiado'
                }
              >
                <select
                  value={cart.customerId ?? ''}
                  onChange={(e) => onSelectCustomer(e.target.value)}
                  className="field-control"
                >
                  <option value="" disabled>
                    Elige al cliente
                  </option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.fiadoBalanceCents > 0 ? `, debe ${formatMxn(c.fiadoBalanceCents)}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          {showPad && (
            <NumPad
              value={inputs[activeField]}
              onChange={(v) => set(activeField, v)}
              fresh={fresh}
              className="content-start"
            />
          )}
        </div>

        <div
          className={`mt-5 flex min-h-16 items-center justify-between gap-3 rounded-xl px-4 py-2 font-bold ${
            evaluation.ok ? 'bg-limon-wash text-limon' : 'bg-sunk text-ink'
          }`}
        >
          {evaluation.ok && mode === 'cash' ? (
            <>
              Cambio
              <span className="numerals text-[44px] font-extrabold">
                {formatMxn(evaluation.changeCents)}
              </span>
            </>
          ) : (
            <span>{evaluation.ok ? 'Listo para confirmar' : evaluation.reason}</span>
          )}
        </div>

        {!cashOpen && (
          <p className="mt-3 text-sm font-bold text-mango">
            La caja está cerrada. La venta se guarda, pero no saldrá en ningún corte.
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {printerStatus === 'ready' ? (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={printTicket}
                onChange={(e) => setPrintTicket(e.target.checked)}
                className="h-6 w-6 accent-cobalt"
              />
              Imprimir ticket
            </label>
          ) : (
            <p className="text-sm text-ink-muted">
              Sin impresora. Al final puedes copiar el ticket.
            </p>
          )}
          <ModalActions className="mt-0">
            <Button variant="ghost" size="lg" onClick={onClose}>
              Volver
            </Button>
            <Button type="submit" variant="money" size="lg" disabled={!evaluation.ok || submitting}>
              {submitting ? 'Guardando…' : 'Confirmar venta'}
            </Button>
          </ModalActions>
        </div>
      </form>
    </Modal>
  );
}
