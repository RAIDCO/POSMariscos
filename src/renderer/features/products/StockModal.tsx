import React, { useState } from 'react';
import type { ProductDto } from '../../../application/types';
import { formatMxn, formatQty, parsePesosToCents } from '../../../domain/format';
import { divRoundHalfUp, lineTotal, MILLI_PER_UNIT } from '../../../domain/money';
import { posClient } from '../../api';
import { ScaleCaptureBar } from '../../components/hardware/ScaleReadout';
import type { Notify } from '../../components/layout/navigation-types';
import { ProductPicture } from '../../components/products/ProductPicture';
import { stockLine } from '../../components/products/readiness';
import { Button, ChoiceChip, Field, FieldGroup } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { readStock } from './product-draft';

/** Something came in, something went out without being sold, or the count was wrong. */
export type StockMode = 'add' | 'remove' | 'count';

const TITLE: Record<StockMode, string> = {
  add: 'Agregar',
  remove: 'Quitar',
  count: 'Corregir lo que hay',
};

const QUESTION: Record<StockMode, { kg: string; piece: string }> = {
  add: { kg: '¿Cuántos kilos llegaron?', piece: '¿Cuántas piezas llegaron?' },
  remove: { kg: '¿Cuántos kilos quitas?', piece: '¿Cuántas piezas quitas?' },
  count: { kg: '¿Cuántos kilos hay de verdad?', piece: '¿Cuántas piezas hay de verdad?' },
};

function readMoney(text: string): number | null {
  try {
    return parsePesosToCents(text.replace(/[$,\s]/g, ''));
  } catch {
    return null;
  }
}

export function StockModal({
  product,
  mode,
  workerId,
  onClose,
  onRefresh,
  onNotify,
}: {
  product: ProductDto;
  mode: StockMode;
  workerId: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [reason, setReason] = useState<'shrinkage' | 'home_use'>('shrinkage');
  const [saving, setSaving] = useState(false);

  const { baseUnit, stockMilli, latestCostPerUnitCents: lastCost } = product;
  const unit = baseUnit === 'kg' ? 'kilo' : 'pieza';
  const typed = readStock(qty);
  const amount = mode !== 'count' && typed === 0 ? null : typed;
  const after =
    amount === null
      ? null
      : { add: stockMilli + amount, remove: stockMilli - amount, count: amount }[mode];
  const tooMuch = after !== null && after < 0;

  const paid = cost.trim() ? readMoney(cost) : undefined;
  const costHint =
    paid === null
      ? 'Escribe solo el número, por ejemplo 1500.'
      : paid !== undefined && amount
        ? `Sale a ${formatMxn(divRoundHalfUp(paid * MILLI_PER_UNIT, amount))} por ${unit}.`
        : lastCost
          ? `Vacío: igual que la última vez, ${formatMxn(lastCost)} por ${unit}.`
          : 'Sirve para saber cuánto ganas.';

  const ready = after !== null && !tooMuch && after !== stockMilli && paid !== null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || amount === null || after === null || saving) return;
    setSaving(true);
    try {
      if (mode === 'add') {
        const costTotalCents = paid ?? (lastCost ? lineTotal(amount, lastCost) : 0);
        await posClient.receivePurchase({
          lines: [{ productId: product.id, qtyMilli: amount, costTotalCents }],
        });
      } else {
        await posClient.adjustInventory({
          productId: product.id,
          qtyDeltaMilli: after - stockMilli,
          reason: mode === 'count' ? 'count_fix' : reason,
          workerId,
        });
      }
      await onRefresh();
      onNotify(`${product.name}: ahora hay ${formatQty(after, baseUnit)}`);
      onClose();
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
            <span className="block text-sm font-normal text-ink-muted">{stockLine(product)}</span>
          </span>
        </span>
      }
      onClose={onClose}
    >
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <Field
          label={QUESTION[mode][baseUnit]}
          hint={
            tooMuch ? (
              <span className="font-bold text-chile">
                Solo hay {formatQty(stockMilli, baseUnit)}.
              </span>
            ) : after !== null ? (
              after === stockMilli ? (
                'Ya cuadra, no hay nada que corregir.'
              ) : (
                `Quedarán ${formatQty(after, baseUnit)}.`
              )
            ) : undefined
          }
        >
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder={baseUnit === 'kg' ? '12.500' : '24'}
            className="field-control numerals text-4xl font-bold"
          />
        </Field>
        {baseUnit === 'kg' && <ScaleCaptureBar onUseWeight={setQty} />}

        {mode === 'add' && (
          <Field label="¿Cuánto pagaste por todo? (opcional)" hint={costHint}>
            <input
              type="text"
              inputMode="decimal"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              className="field-control numerals text-2xl font-bold"
            />
          </Field>
        )}
        {mode === 'remove' && (
          <FieldGroup label="¿Por qué?">
            <div className="grid grid-cols-2 gap-1.5">
              <ChoiceChip
                selected={reason === 'shrinkage'}
                className="justify-center"
                onClick={() => setReason('shrinkage')}
              >
                Se echó a perder
              </ChoiceChip>
              <ChoiceChip
                selected={reason === 'home_use'}
                className="justify-center"
                onClick={() => setReason('home_use')}
              >
                Para la casa
              </ChoiceChip>
            </div>
          </FieldGroup>
        )}

        <ModalActions>
          <Button variant="ghost" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={!ready || saving}>
            {saving ? 'Guardando…' : TITLE[mode]}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
