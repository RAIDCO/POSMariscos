import React, { useState } from 'react';
import type { AdjustmentReason, ProductDto, WorkerDto } from '../../../application/types';
import { formatQty, parseQtyToMilli } from '../../../domain/format';
import { posClient } from '../../api';
import { ScaleCaptureBar } from '../../components/hardware/ScaleReadout';
import type { Notify } from '../../components/layout/navigation-types';
import { ProductPicker } from '../../components/products/ProductPicker';
import { Button, ChoiceChip, Field, FieldGroup, PinInput } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

const REASONS: { value: AdjustmentReason; label: string; help: string }[] = [
  {
    value: 'home_use',
    label: 'Para casa',
    help: 'Lo que se come la familia. No pide PIN.',
  },
  {
    value: 'shrinkage',
    label: 'Merma',
    help: 'Se echó a perder, se limpió o perdió agua. Pide PIN desde 5 kg.',
  },
  {
    value: 'other',
    label: 'Otra salida',
    help: 'Regalo, muestra o cambio. Pide PIN desde 5 kg.',
  },
  {
    value: 'count_fix',
    label: 'Corregir lo que hay',
    help: 'Cuenta o pesa lo que tienes y el programa se ajusta. Pide PIN.',
  },
];

/** From this amount on, the store asks the manager (the main process enforces it too). */
const PIN_FROM_MILLI = 5000;

export function AdjustForm({
  initialReason,
  products,
  workers,
  productId,
  onSelectProduct,
  onDone,
  onRefresh,
  onNotify,
}: {
  initialReason: AdjustmentReason;
  products: ProductDto[];
  workers: WorkerDto[];
  productId: string;
  onSelectProduct: (productId: string) => void;
  onDone: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [reason, setReason] = useState<AdjustmentReason>(initialReason);
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [workerId, setWorkerId] = useState(workers[0]?.id ?? '');
  const [pin, setPin] = useState('');
  const [saving, setSaving] = useState(false);

  const product = products.find((p) => p.id === productId);
  const unit = product?.baseUnit ?? 'kg';
  const counting = reason === 'count_fix';
  const typed = (() => {
    if (counting && /^0+(\.0*)?$/.test(qty.trim())) return 0;
    try {
      return parseQtyToMilli(qty);
    } catch {
      return null;
    }
  })();
  // Counting: the person says what there is and the difference comes out by itself.
  const delta = typed === null || !product ? null : counting ? typed - product.stockMilli : -typed;
  const needsPin = counting || (reason !== 'home_use' && (typed ?? 0) >= PIN_FROM_MILLI);
  const tooMuch = product !== undefined && delta !== null && product.stockMilli + delta < 0;
  const ready = delta !== null && delta !== 0 && !tooMuch && (!needsPin || pin.trim() !== '');

  const summary = (() => {
    if (!product || delta === null) return '';
    if (tooMuch) return `Solo hay ${formatQty(product.stockMilli, unit)}.`;
    if (delta === 0) return 'Ya cuadra, no hay nada que corregir.';
    const left = formatQty(product.stockMilli + delta, unit);
    if (counting)
      return `${delta > 0 ? 'Sobran' : 'Faltan'} ${formatQty(Math.abs(delta), unit)}. Quedará en ${left}.`;
    return `Quedarán ${left}.`;
  })();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || delta === null || !ready || saving) return;
    setSaving(true);
    try {
      await posClient.adjustInventory({
        productId: product.id,
        qtyDeltaMilli: delta,
        reason,
        note: note.trim() || undefined,
        workerId,
        pin: needsPin ? pin.trim() : undefined,
      });
      await onRefresh();
      onNotify(
        counting
          ? `${product.name} corregido a ${formatQty(product.stockMilli + delta, unit)}`
          : `Salieron ${formatQty(-delta, unit)} de ${product.name}`,
      );
      onDone();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void save(e)}
      className="mx-auto max-w-2xl rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <h2 className="text-xl font-extrabold text-ink">Casa o merma</h2>
      <p className="mt-1 text-sm text-ink-muted">Producto que salió sin venderse.</p>

      <div className="mt-4 space-y-5">
        <FieldGroup label="¿Qué pasó?" hint={REASONS.find((r) => r.value === reason)?.help}>
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <ChoiceChip
                key={r.value}
                selected={reason === r.value}
                onClick={() => setReason(r.value)}
              >
                {r.label}
              </ChoiceChip>
            ))}
          </div>
        </FieldGroup>

        <ProductPicker products={products} value={productId} onChange={onSelectProduct} />

        {product && (
          <>
            {unit === 'kg' && <ScaleCaptureBar onUseWeight={setQty} />}
            <Field
              label={
                counting
                  ? unit === 'kg'
                    ? '¿Cuántos kilos hay de verdad?'
                    : '¿Cuántas piezas hay de verdad?'
                  : unit === 'kg'
                    ? '¿Cuántos kilos salieron?'
                    : '¿Cuántas piezas salieron?'
              }
              hint={
                summary ? (
                  <span className={tooMuch ? 'font-bold text-chile' : ''}>{summary}</span>
                ) : undefined
              }
            >
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder={unit === 'kg' ? '1.500' : '2'}
                className="field-control numerals max-w-64 text-3xl font-bold"
              />
            </Field>
          </>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="¿Quién lo anota?">
            <select
              value={workerId}
              onChange={(e) => setWorkerId(e.target.value)}
              className="field-control"
            >
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nota (opcional)">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="La comida del viernes"
              className="field-control"
            />
          </Field>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-end justify-end gap-2 border-t border-line pt-4">
        {needsPin && (
          <Field label="PIN del encargado" className="mr-auto">
            <PinInput value={pin} onChange={setPin} />
          </Field>
        )}
        <Button variant="ghost" size="lg" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" size="lg" disabled={!ready || saving}>
          {saving ? 'Guardando…' : counting ? 'Corregir' : 'Anotar salida'}
        </Button>
      </div>
    </form>
  );
}
