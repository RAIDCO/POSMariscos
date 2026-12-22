import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { CustomerDto, ProductDto } from '../../../application/types';
import { parseQtyToMilli } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { ProductPicker } from '../../components/products/ProductPicker';
import { Button, ChoiceChip, Field, IconButton } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { formatCalendarDate } from '../../format-time';

interface NewOrderFormProps {
  customers: CustomerDto[];
  products: ProductDto[];
  onSuccess: () => Promise<void>;
  onCancel?: (() => void) | undefined;
  scannedProduct: { id: string; nonce: number } | null;
  onNotify: Notify;
}

/** The date some days from today, as the calendar on the wall says it. */
function localDay(daysAhead = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function NewOrderForm({
  customers,
  products,
  onSuccess,
  onCancel,
  scannedProduct,
  onNotify,
}: NewOrderFormProps): React.JSX.Element {
  const [customerId, setCustomerId] = useState<string>('');
  const [dueAt, setDueAt] = useState<string>(localDay());
  const [note, setNote] = useState<string>('');
  const [items, setItems] = useState<{ productId: string; qtyInput: string }[]>([
    { productId: '', qtyInput: '' },
  ]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!scannedProduct) return;
    setItems((prev) => {
      if (prev.some((it) => it.productId === scannedProduct.id)) return prev;
      const line = { productId: scannedProduct.id, qtyInput: '' };
      return [...prev.filter((it) => it.productId !== ''), line];
    });
  }, [scannedProduct]);

  const updateItem = (idx: number, patch: Partial<{ productId: string; qtyInput: string }>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await posClient.createOrder({
        customerId: customerId || null,
        dueAt,
        note: note.trim() || null,
        items: items.map((it) => ({
          productId: it.productId,
          qtyMilli: parseQtyToMilli(it.qtyInput),
        })),
      });
      onNotify('Pedido anotado');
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
      <h2 className="text-xl font-extrabold text-ink">Nuevo pedido</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Cuando pasen por él, lo cargas a una cuenta con un toque y lo cobras.
      </p>

      <div className="mt-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Cliente">
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="field-control font-bold"
            >
              <option value="">Cliente de mostrador</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Se entrega el" hint={formatCalendarDate(dueAt)}>
            <input
              type="date"
              required
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="field-control"
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Días próximos">
          {[0, 1, 2, 3, 4]
            .map((n) => localDay(n))
            .map((day, i) => (
              <ChoiceChip key={day} selected={dueAt === day} onClick={() => setDueAt(day)}>
                {i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : formatCalendarDate(day)}
              </ChoiceChip>
            ))}
        </div>

        <fieldset className="rounded-xl border border-line p-4">
          <legend className="px-1 text-[13px] font-bold text-ink-muted">Productos</legend>
          <div className="space-y-2">
            {items.map((it, idx) => {
              const product = products.find((p) => p.id === it.productId);
              return (
                <div key={idx} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <ProductPicker
                      compact
                      products={products}
                      value={it.productId}
                      onChange={(productId) => updateItem(idx, { productId })}
                    />
                  </div>
                  <div className="relative w-32">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Cantidad"
                      value={it.qtyInput}
                      onChange={(e) => updateItem(idx, { qtyInput: e.target.value })}
                      placeholder="0"
                      className="field-control pr-11 text-right font-bold tabular-nums"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-ink-muted">
                      {product?.baseUnit === 'piece' ? 'pza' : 'kg'}
                    </span>
                  </div>
                  <IconButton
                    label="Quitar producto"
                    tone="danger"
                    disabled={items.length === 1}
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <X className="h-4 w-4" />
                  </IconButton>
                </div>
              );
            })}
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="mt-2"
            onClick={() => setItems((prev) => [...prev, { productId: '', qtyInput: '' }])}
          >
            <Plus className="h-4 w-4" />
            Otro producto
          </Button>
        </fieldset>

        <Field label="Nota (opcional)">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Limpio y pelado, pasa el viernes a las 10"
            className="field-control"
          />
        </Field>
      </div>

      <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button
          type="submit"
          variant="primary"
          disabled={saving || items.some((it) => it.productId === '' || it.qtyInput.trim() === '')}
        >
          {saving ? 'Guardando…' : 'Guardar pedido'}
        </Button>
      </div>
    </form>
  );
}
