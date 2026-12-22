import React, { useEffect, useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import type { AdjustmentReason, ProductDto, WorkerDto } from '../../../application/types';
import { formatQty, parseQtyToMilli } from '../../../domain/format';
import { posClient } from '../../api';
import { InlineScaleCaptureBar } from '../../components/hardware/ScaleCaptureBar';
import { Button, Field, SegmentedControl } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

interface InventoryAdjustmentFormProps {
  products: ProductDto[];
  workers: WorkerDto[];
  initialProductId?: string | undefined;
  initialReason?: AdjustmentReason | undefined;
  onSuccess: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

const REASONS: { value: AdjustmentReason; label: string; help: string }[] = [
  { value: 'home_use', label: 'Para casa o comida', help: 'No pide PIN.' },
  { value: 'shrinkage', label: 'Merma', help: 'Limpieza, deshielo o producto echado a perder. Pide PIN desde 5 kg.' },
  { value: 'count_fix', label: 'Corregir conteo', help: 'Cuando el refri no cuadra con el sistema. Siempre pide PIN.' },
  { value: 'other', label: 'Otro', help: 'Pide PIN desde 5 kg.' },
];

export function InventoryAdjustmentForm({
  products,
  workers,
  initialProductId,
  initialReason,
  onSuccess,
  onNotify,
}: InventoryAdjustmentFormProps): React.JSX.Element {
  const [productId, setProductId] = useState<string>(initialProductId || (products[0]?.id ?? ''));
  const [reason, setReason] = useState<AdjustmentReason>(initialReason ?? 'home_use');
  const [countDirection, setCountDirection] = useState<'out' | 'in'>('out');
  const [qtyInput, setQtyInput] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [workerId, setWorkerId] = useState<string>(workers[0]?.id ?? '');
  const [pin, setPin] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialProductId) setProductId(initialProductId);
  }, [initialProductId]);
  useEffect(() => {
    if (initialReason) setReason(initialReason);
  }, [initialReason]);

  const product = products.find((p) => p.id === productId) ?? products[0];
  // Only a count correction can add stock; home use, shrinkage and "other" always take it out.
  const direction: 'out' | 'in' = reason === 'count_fix' ? countDirection : 'out';
  const qtyMilli = (() => {
    try {
      return parseQtyToMilli(qtyInput);
    } catch {
      return null;
    }
  })();
  const needsPin = reason === 'count_fix' || (reason !== 'home_use' && (qtyMilli ?? 0) >= 5000);
  const reasonHelp = REASONS.find((r) => r.value === reason)?.help;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyMilli === null || saving) return;
    setSaving(true);
    try {
      await posClient.adjustInventory({
        productId,
        qtyDeltaMilli: direction === 'out' ? -qtyMilli : qtyMilli,
        reason,
        note: note.trim() || undefined,
        workerId,
        pin: pin.trim() || undefined,
      });
      setNote('');
      setPin('');
      setQtyInput('');
      onNotify(
        `Listo: ${direction === 'out' ? 'salieron' : 'entraron'} ${formatQty(qtyMilli, product?.baseUnit ?? 'kg')} de ${product?.name ?? ''}`,
      );
      await onSuccess();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="mx-auto max-w-2xl rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <h2 className="text-xl font-extrabold text-ink">Producto para casa o merma</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Registra lo que sale del refri sin venderse, o corrige el conteo.
      </p>

      <div className="mt-5 space-y-5">
        <Field label="Producto">
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className="field-control font-bold">
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (hay {formatQty(p.stockMilli, p.baseUnit)})
              </option>
            ))}
          </select>
        </Field>

        <Field label="Motivo" hint={reasonHelp}>
          <SegmentedControl<AdjustmentReason>
            label="Motivo"
            value={reason}
            onChange={setReason}
            className="flex w-full flex-wrap"
            options={REASONS.map((r) => ({ value: r.value, label: r.label }))}
          />
        </Field>

        {reason === 'count_fix' && (
          <Field label="Dirección">
            <SegmentedControl<'out' | 'in'>
              label="Dirección del ajuste"
              value={countDirection}
              onChange={setCountDirection}
              options={[
                { value: 'out', label: 'Hay menos de lo que dice' },
                { value: 'in', label: 'Hay más de lo que dice' },
              ]}
            />
          </Field>
        )}

        {product?.baseUnit === 'kg' && <InlineScaleCaptureBar onApplyWeightKg={setQtyInput} />}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={`Cantidad (${product?.baseUnit === 'kg' ? 'kg' : 'piezas'})`}>
            <input
              type="text"
              inputMode="decimal"
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              placeholder={product?.baseUnit === 'kg' ? '1.500' : '2'}
              className="field-control numerals text-2xl font-bold"
            />
          </Field>
          <Field label="Lo registra">
            <select value={workerId} onChange={(e) => setWorkerId(e.target.value)} className="field-control">
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Nota (opcional)">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Por ejemplo: camarón para la comida del viernes"
            className="field-control"
          />
        </Field>

        {needsPin && (
          <div className="rounded-xl bg-mango-wash p-4">
            <Field
              label={
                <span className="flex items-center gap-1.5 text-mango">
                  <LockKeyhole className="h-4 w-4" />
                  Este ajuste lo autoriza el encargado
                </span>
              }
            >
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="PIN"
                className="field-control max-w-48 tracking-[0.4em]"
              />
            </Field>
          </div>
        )}

        <div className="flex justify-end border-t border-line pt-4">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={qtyMilli === null || saving || (needsPin && pin.trim() === '')}
          >
            {saving ? 'Guardando…' : direction === 'in' ? 'Sumar al refri' : 'Descontar del refri'}
          </Button>
        </div>
      </div>
    </form>
  );
}
