import React, { useState } from 'react';
import type { ProductDto } from '../../../application/types';
import { parsePesosToCents, parseQtyToMilli } from '../../../domain/format';
import { posClient } from '../../api';
import { ScaleCaptureBar } from '../hardware/ScaleReadout';
import type { Notify } from '../layout/navigation-types';
import { needsCount, needsPrice } from './readiness';
import { ProductPicture } from './ProductPicture';
import { Button, Field } from '../ui/controls';
import { Modal, ModalActions } from '../ui/Modal';
import { errorMessage } from '../../error-messages';

const read = (parse: (text: string) => number, text: string): number | null => {
  try {
    const value = parse(text.replace(/[$,\s]/g, ''));
    return value > 0 ? value : null;
  } catch {
    return null;
  }
};

/** What is missing before a product can be sold for the first time. It is asked only once. */
export function PrepareModal({
  product,
  workerId,
  saveLabel,
  onReady,
  onClose,
  onNotify,
}: {
  product: ProductDto;
  workerId: string;
  /** What happens next: "Guardar y vender" at the counter, only "Guardar" in the inventory. */
  saveLabel: string;
  onReady: (product: ProductDto) => Promise<void>;
  onClose: () => void;
  onNotify: Notify;
}): React.JSX.Element {
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [saving, setSaving] = useState(false);
  const asksPrice = needsPrice(product);
  const asksCount = needsCount(product);
  const isKg = product.baseUnit === 'kg';
  const priceCents = read(parsePesosToCents, price);
  const stockMilli = read(parseQtyToMilli, stock);
  const ready = (!asksPrice || priceCents !== null) && (!asksCount || stockMilli !== null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    try {
      const saved = await posClient.prepareProduct({
        productId: product.id,
        workerId,
        ...(asksPrice && priceCents !== null ? { priceCents } : {}),
        ...(asksCount && stockMilli !== null ? { stockMilli } : {}),
      });
      await onReady(saved);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
      setSaving(false);
    }
  };

  return (
    <Modal
      title={
        <span className="flex items-center gap-3">
          <ProductPicture product={product} />
          <span>
            {product.name}
            <span className="block text-sm font-normal text-ink-muted">
              Falta esto para poder venderlo. Se pregunta solo una vez.
            </span>
          </span>
        </span>
      }
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {asksPrice && (
            <Field label={isKg ? '¿A cómo el kilo?' : '¿Cuánto cuesta?'} hint="En pesos.">
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="45"
                className="field-control numerals text-3xl font-bold text-pino"
              />
            </Field>
          )}
          {asksCount && (
            <Field
              label={isKg ? '¿Cuántos kilos hay?' : '¿Cuántas piezas hay?'}
              hint="Más o menos está bien. Luego se corrige en Inventario."
            >
              <input
                type="text"
                inputMode="decimal"
                autoFocus={!asksPrice}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                placeholder={isKg ? '10' : '12'}
                className="field-control numerals text-3xl font-bold"
              />
            </Field>
          )}
        </div>
        {asksCount && isKg && <ScaleCaptureBar onUseWeight={setStock} />}
        <ModalActions>
          <Button variant="ghost" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={!ready || saving}>
            {saving ? 'Guardando…' : saveLabel}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
