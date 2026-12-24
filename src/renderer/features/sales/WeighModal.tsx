import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { PresentationDto, ProductDto } from '../../../application/types';
import { formatMxn, formatQty, parseQtyToMilli } from '../../../domain/format';
import { lineTotal, MILLI_PER_UNIT } from '../../../domain/money';
import type { PriceList } from '../../../domain/pricing';
import { useHardware } from '../../components/hardware/HardwareContext';
import { describeScale, formatKg } from '../../components/hardware/ScaleReadout';
import { ProductPicture } from '../../components/products/ProductPicture';
import { Button } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { NumPad } from '../../components/ui/NumPad';

const KG_PRESETS = [
  { label: '¼', value: '0.250' },
  { label: '½', value: '0.500' },
  { label: '¾', value: '0.750' },
  { label: '1', value: '1' },
  { label: '1½', value: '1.5' },
  { label: '2', value: '2' },
];

function tryParseQty(input: string): number | null {
  try {
    return parseQtyToMilli(input.endsWith('.') ? input.slice(0, -1) : input);
  } catch {
    return null;
  }
}

/** With a scale connected the weight fills in by itself; typing anything takes over from it. */
export interface WeighTarget {
  product: ProductDto;
  pres: PresentationDto | null;
  mode?: 'add' | 'replace';
  initialQtyMilli?: number;
}

export function WeighModal({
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
  const { scale } = useHardware();
  const isKg = product.baseUnit === 'kg';
  const [pres, setPres] = useState<PresentationDto | null>(presentation);
  const [typed, setTyped] = useState<string | null>(() =>
    initialQtyMilli ? String(initialQtyMilli / MILLI_PER_UNIT) : isKg ? null : '1',
  );
  /** The first key replaces what was there, like on a calculator. */
  const [fresh, setFresh] = useState(true);

  const scaleOn = isKg && (scale.mode === 'live' || scale.mode === 'practice');
  const fromScale = typed === null && scaleOn && (scale.netMilli ?? 0) > 0;
  const shown = typed ?? (fromScale ? formatKg(scale.netMilli) : '');
  const qtyMilli = tryParseQty(shown);
  const tooMuch = qtyMilli !== null && mode === 'add' && qtyMilli > product.stockMilli;
  const ready = qtyMilli !== null && !tooMuch && (!fromScale || scale.stable);
  const unitPrice =
    priceList === 'wholesale' ? product.wholesalePriceCents : product.retailPriceCents;
  const unit = isKg ? 'kg' : 'pza';

  const type = (value: string) => {
    // The same weight as the scale is still the scale's, for example after a stray scan.
    setTyped(scaleOn && value !== '' && value === formatKg(scale.netMilli) ? null : value);
    setFresh(false);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (ready) onConfirm(qtyMilli, pres?.id ?? null);
  };

  return (
    <Modal
      title={
        <span className="flex items-center gap-3">
          <ProductPicture product={product} />
          <span>
            {product.name}
            <span className="block text-sm font-normal text-ink-muted">
              {formatMxn(unitPrice)} por {unit}
              {priceList === 'wholesale' && ', mayoreo'}
            </span>
          </span>
        </span>
      }
      onClose={onClose}
      maxWidthClass="max-w-[680px]"
    >
      <form onSubmit={submit}>
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_228px]">
          <div className="flex min-w-0 flex-col gap-4">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-bold text-ink-muted">
                {isKg ? (pres ? `Peso de ${pres.name}` : '¿Cuánto pesa?') : '¿Cuántas piezas?'}
              </span>
              <span className="relative block">
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  value={shown}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => type(e.target.value)}
                  placeholder={isKg ? '0.000' : '0'}
                  className={`field-control numerals py-3 pr-16 text-[56px] font-extrabold ${
                    !fromScale
                      ? ''
                      : scale.mode === 'practice'
                        ? 'border-mango bg-mango-wash'
                        : 'border-pino bg-pino-wash'
                  }`}
                />
                <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-lg font-bold text-ink-muted">
                  {unit}
                </span>
              </span>
            </label>

            {scaleOn && (
              <div className="-mt-2 flex min-h-8 flex-wrap items-center justify-between gap-2 text-[13px] font-bold">
                {typed !== null ? (
                  <Button variant="quiet" onClick={() => setTyped(null)}>
                    Volver a la báscula ({formatKg(scale.netMilli)} kg)
                  </Button>
                ) : (
                  <>
                    <span className={describeScale(scale).tone}>
                      {scale.state === 'ok' && !fromScale
                        ? 'Pon el producto en la báscula'
                        : describeScale(scale).text}
                      {scale.mode === 'practice' && (
                        <span className="block text-mango">Peso de práctica, no es real</span>
                      )}
                    </span>
                    {scale.tareMilli > 0 ? (
                      <Button className="text-mango" onClick={scale.clearTare}>
                        Menos charola {formatKg(scale.tareMilli)} kg
                        <X className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button disabled={!fromScale || !scale.stable} onClick={scale.tare}>
                        Descontar charola
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}

            {isKg && !pres && (
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {KG_PRESETS.map((p) => (
                  <Button
                    key={p.value}
                    variant="secondary"
                    className="px-0 text-base"
                    aria-label={`${p.label} kilo`}
                    onClick={() => {
                      setTyped(p.value);
                      setFresh(true);
                    }}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            )}

            {mode === 'add' && product.presentations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {product.presentations.map((p) => (
                  <Button
                    key={p.id}
                    variant={
                      pres?.id === p.id ? 'primary' : p.qtyMilli !== null ? 'quiet' : 'secondary'
                    }
                    title={
                      p.qtyMilli === null
                        ? 'Se pesa cada vez'
                        : `Agrega ${formatQty(p.qtyMilli, product.baseUnit)}`
                    }
                    onClick={() =>
                      p.qtyMilli !== null
                        ? onConfirm(p.qtyMilli, p.id)
                        : setPres(pres?.id === p.id ? null : p)
                    }
                  >
                    {p.qtyMilli !== null && <Plus className="h-4 w-4" />}
                    {p.name}
                  </Button>
                ))}
              </div>
            )}
          </div>

          <NumPad
            value={shown}
            onChange={type}
            fresh={fresh || typed === null}
            maxDecimals={isKg ? 3 : 0}
            className="content-start"
          />
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
          <div>
            <div className={`text-sm ${tooMuch ? 'font-bold text-chile' : 'text-ink-muted'}`}>
              {tooMuch
                ? `Solo hay ${formatQty(product.stockMilli, product.baseUnit)}`
                : qtyMilli !== null
                  ? `${formatQty(qtyMilli, product.baseUnit)} a ${formatMxn(unitPrice)}`
                  : 'Escribe la cantidad'}
            </div>
            <div className="numerals text-[44px] font-extrabold text-ink">
              {formatMxn(qtyMilli !== null ? lineTotal(qtyMilli, unitPrice) : 0)}
            </div>
          </div>
          <ModalActions className="mt-0">
            <Button variant="ghost" size="lg" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="lg" disabled={!ready}>
              {mode === 'replace' ? 'Guardar cantidad' : 'Agregar'}
            </Button>
          </ModalActions>
        </div>
      </form>
    </Modal>
  );
}
