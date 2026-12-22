import React, { useEffect, useState } from 'react';
import type { CartItemDto, PresentationDto, ProductDto } from '../../../application/types';
import { formatMxn, formatQty, parsePesosToCents, parseQtyToMilli } from '../../../domain/format';
import { lineTotal, MILLI_PER_UNIT } from '../../../domain/money';
import type { PriceList } from '../../../domain/pricing';
import { useHardware } from '../../components/hardware/HardwareContext';
import { InlineScaleCaptureBar } from '../../components/hardware/ScaleCaptureBar';
import { Button, Field } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';

export { CheckoutModal, SaleReceiptModal } from './CheckoutModal';

const KG_PRESETS = ['0.250', '0.500', '0.750', '1', '1.5', '2', '5'];

function tryParseQty(input: string): number | null {
  try {
    return parseQtyToMilli(input);
  } catch {
    return null;
  }
}

export function WeightQuantityModal({
  product,
  presentation,
  priceList,
  initialQtyMilli,
  mode = 'add',
  onConfirm,
  onClose,
}: {
  product: ProductDto;
  presentation: PresentationDto | null;
  priceList: PriceList;
  initialQtyMilli?: number | undefined;
  mode?: 'add' | 'replace' | undefined;
  onConfirm: (qtyMilli: number, presentationId: string | null) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { scaleReading, netWeightMilli, netWeightKg, scaleStatus, scaleConnectedMode } =
    useHardware();
  const isKg = product.baseUnit === 'kg';
  const [pres, setPres] = useState<PresentationDto | null>(presentation);
  const [userTyped, setUserTyped] = useState<boolean>(mode === 'replace');
  const [qtyInput, setQtyInput] = useState<string>(() => {
    if (initialQtyMilli !== undefined && initialQtyMilli > 0) {
      return isKg
        ? (initialQtyMilli / MILLI_PER_UNIT).toFixed(3)
        : String(initialQtyMilli / MILLI_PER_UNIT);
    }
    if (presentation?.qtyMilli) return String(presentation.qtyMilli / MILLI_PER_UNIT);
    if (isKg && scaleStatus === 'ok' && scaleReading.stable && netWeightMilli > 0) {
      return netWeightKg.toFixed(3);
    }
    return isKg ? '' : '1';
  });

  // Live Torrey PCR auto-fill: when connected via serial and cashier drops bag on the platter,
  // auto-update the weight field until the cashier starts typing manually.
  useEffect(() => {
    if (!isKg || userTyped || scaleConnectedMode !== 'serial') return;
    if (scaleStatus === 'ok' && scaleReading.stable && netWeightMilli > 0) {
      setQtyInput(netWeightKg.toFixed(3));
    }
  }, [isKg, userTyped, scaleConnectedMode, scaleStatus, scaleReading.stable, netWeightMilli, netWeightKg]);

  const qtyMilli = tryParseQty(qtyInput);
  const unitPriceCents =
    priceList === 'wholesale' ? product.wholesalePriceCents : product.retailPriceCents;
  const subtotal = qtyMilli !== null ? lineTotal(qtyMilli, unitPriceCents) : null;
  const unitWord = isKg ? 'kg' : 'pza';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyMilli !== null) onConfirm(qtyMilli, pres ? pres.id : null);
  };

  return (
    <Modal
      title={mode === 'replace' ? `Cambiar cantidad: ${product.name}` : product.name}
      subtitle={
        pres
          ? `${pres.name}: pesa la caja y confirma el peso real`
          : `${formatMxn(unitPriceCents)} por ${unitWord}, ${priceList === 'wholesale' ? 'mayoreo' : 'menudeo'}`
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {isKg && (
          <InlineScaleCaptureBar
            onApplyWeightKg={(kg) => {
              setUserTyped(false);
              setQtyInput(kg);
            }}
          />
        )}

        <Field label={isKg ? 'Kilos' : 'Piezas'}>
          <div className="relative">
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={qtyInput}
              onChange={(e) => {
                setUserTyped(true);
                setQtyInput(e.target.value);
              }}
              placeholder={isKg ? '1.250' : '1'}
              className="field-control numerals pr-14 text-4xl font-bold"
            />
            <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-base font-bold text-ink-muted">
              {unitWord}
            </span>
          </div>
        </Field>

        {mode === 'add' && product.presentations.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[13px] font-bold text-ink-muted">Presentación</span>
            <Button size="sm" variant={pres ? 'secondary' : 'primary'} onClick={() => setPres(null)}>
              Suelto
            </Button>
            {product.presentations.map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant={pres?.id === p.id ? 'primary' : 'secondary'}
                title={p.qtyMilli === null ? 'Se pesa' : `Agrega ${formatQty(p.qtyMilli, product.baseUnit)}`}
                onClick={() => (p.qtyMilli !== null ? onConfirm(p.qtyMilli, p.id) : setPres(p))}
              >
                {p.name}
              </Button>
            ))}
          </div>
        )}

        {isKg && !pres && (
          <div className="flex flex-wrap gap-1.5">
            {KG_PRESETS.map((preset) => (
              <Button
                key={preset}
                size="sm"
                variant="secondary"
                onClick={() => {
                  setUserTyped(true);
                  setQtyInput(preset);
                }}
              >
                {preset.startsWith('0.') ? `${Number(preset) * 1000} g` : `${preset} kg`}
              </Button>
            ))}
          </div>
        )}

        <div className="flex items-baseline justify-between rounded-xl bg-hielo px-4 py-3">
          <span className="text-sm text-ink-muted">
            {qtyMilli !== null
              ? `${formatQty(qtyMilli, product.baseUnit)} × ${formatMxn(unitPriceCents)}`
              : 'Coloca en la Torrey o escribe la cantidad'}
          </span>
          <span className="numerals text-3xl font-extrabold text-ink">
            {subtotal !== null ? formatMxn(subtotal) : '—'}
          </span>
        </div>

        <ModalActions>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={qtyMilli === null}>
            {mode === 'replace' ? 'Guardar cantidad' : 'Agregar a la cuenta'}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}

export function PriceOverrideModal({
  item,
  onConfirm,
  onClose,
}: {
  item: CartItemDto;
  onConfirm: (newPriceCents: number | null, pin: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [priceInput, setPriceInput] = useState<string>(
    (item.effectiveUnitPriceCents / 100).toFixed(2),
  );
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const normal =
    item.unitPriceOverrideCents !== null ? 'precio de lista' : formatMxn(item.effectiveUnitPriceCents);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cents = priceInput.trim() === '' ? null : parsePesosToCents(priceInput.replace(/[$,]/g, ''));
      onConfirm(cents, pin);
    } catch {
      setError('Escribe el precio con números, por ejemplo 180 o 180.50.');
    }
  };

  return (
    <Modal
      title={`Precio especial: ${item.productName}`}
      subtitle="Lo autoriza el encargado con su PIN y queda en la bitácora."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field
          label={`Precio por ${item.baseUnit === 'kg' ? 'kilo' : 'pieza'}`}
          hint={`Déjalo vacío para volver al ${normal}.`}
        >
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={priceInput}
            onChange={(e) => {
              setPriceInput(e.target.value);
              setError(null);
            }}
            className="field-control numerals text-3xl font-bold"
          />
        </Field>
        <Field label="PIN del encargado">
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="field-control text-xl tracking-[0.4em]"
          />
        </Field>
        {error && <p className="text-sm font-bold text-chile">{error}</p>}
        <ModalActions>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={pin.trim() === ''}>
            Autorizar precio
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
