import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { ProductDto, ReceivePurchaseLineInput, SupplierDto } from '../../../application/types';
import { formatMxn, formatQty, parsePesosToCents, parseQtyToMilli } from '../../../domain/format';
import { divRoundHalfUp, lineTotal, MAX_QTY_MILLI, MILLI_PER_UNIT } from '../../../domain/money';
import { posClient } from '../../api';
import { ScaleCaptureBar } from '../../components/hardware/ScaleReadout';
import type { Notify } from '../../components/layout/navigation-types';
import { ProductPicker } from '../../components/products/ProductPicker';
import { ProductPicture } from '../../components/products/ProductPicture';
import { Button, ChoiceChip, Field, FieldGroup, IconButton } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

interface Line extends ReceivePurchaseLineInput {
  product: ProductDto;
}

function attempt<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

/** One delivery, with as many products as the supplier brought. */
export function PurchaseForm({
  products,
  suppliers,
  productId,
  onSelectProduct,
  onDone,
  onRefresh,
  onNotify,
}: {
  products: ProductDto[];
  suppliers: SupplierDto[];
  productId: string;
  onSelectProduct: (productId: string) => void;
  onDone: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [supplierId, setSupplierId] = useState('');
  const [newSupplier, setNewSupplier] = useState<string | null>(null);
  const [presentationId, setPresentationId] = useState<string | null>(null);
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPresentationId(null);
    setQty('');
    setCost('');
  }, [productId]);

  const product = products.find((p) => p.id === productId);
  const pres = product?.presentations.find((pr) => pr.id === presentationId) ?? null;
  const byPackage = pres !== null && pres.qtyMilli !== null;
  const unit = product?.baseUnit === 'kg' ? 'kg' : 'pza';

  const typedQty = attempt(() => parseQtyToMilli(qty));
  const pieces =
    byPackage && typedQty !== null
      ? Math.round((typedQty / MILLI_PER_UNIT) * (pres.qtyMilli ?? 0))
      : typedQty;
  const qtyMilli = pieces !== null && pieces <= MAX_QTY_MILLI ? pieces : null;
  const lastCost = product?.latestCostPerUnitCents ?? null;
  const typedCost = cost.trim()
    ? attempt(() => parsePesosToCents(cost.replace(/[$,\s]/g, '')))
    : undefined;
  const costCents =
    typedCost !== undefined
      ? typedCost
      : qtyMilli !== null && lastCost !== null
        ? lineTotal(qtyMilli, lastCost)
        : 0;
  const current: Line | null =
    product && qtyMilli !== null && qtyMilli > 0 && costCents !== null
      ? {
          product,
          productId: product.id,
          presentationId: pres?.id ?? null,
          qtyMilli,
          costTotalCents: costCents,
        }
      : null;
  const all = current ? [...lines, current] : lines;
  const total = all.reduce((sum, l) => sum + l.costTotalCents, 0);

  const addLine = () => {
    if (!current) return;
    setLines((prev) => [...prev, current]);
    onSelectProduct('');
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (all.length === 0 || saving) return;
    setSaving(true);
    try {
      let supplier = supplierId || null;
      if (newSupplier?.trim())
        supplier = (await posClient.createSupplier(newSupplier.trim(), null)).id;
      await posClient.receivePurchase({
        supplierId: supplier,
        lines: all.map(({ product: _product, ...line }) => line),
      });
      await onRefresh();
      onNotify(
        all.length === 1 && all[0]
          ? `Entraron ${formatQty(all[0].qtyMilli, all[0].product.baseUnit)} de ${all[0].product.name}`
          : `Compra guardada: ${all.length} productos`,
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
      <h2 className="text-xl font-extrabold text-ink">Registrar compra</h2>

      {lines.length > 0 && (
        <ul className="mt-4 rounded-xl bg-hielo px-3">
          {lines.map((line, i) => (
            <li
              key={`${line.productId}-${i}`}
              className="flex items-center gap-3 border-b border-line py-2 last:border-b-0"
            >
              <ProductPicture product={line.product} size="sm" className="bg-surface" />
              <span className="min-w-0 flex-1 truncate font-bold text-ink">
                {line.product.name}
              </span>
              <span className="text-sm text-ink tabular-nums">
                {formatQty(line.qtyMilli, line.product.baseUnit)}
              </span>
              <span className="w-24 text-right text-sm font-bold text-ink tabular-nums">
                {formatMxn(line.costTotalCents)}
              </span>
              <IconButton
                label={`Quitar ${line.product.name}`}
                tone="danger"
                onClick={() => setLines((p) => p.filter((_, x) => x !== i))}
              >
                <X className="h-4 w-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 space-y-5">
        <ProductPicker products={products} value={productId} onChange={onSelectProduct} />

        {product && (
          <>
            {product.presentations.length > 0 && (
              <FieldGroup label="¿Cómo llegó?">
                <div className="flex flex-wrap gap-1.5">
                  <ChoiceChip selected={pres === null} onClick={() => setPresentationId(null)}>
                    Suelto
                  </ChoiceChip>
                  {product.presentations.map((pr) => (
                    <ChoiceChip
                      key={pr.id}
                      selected={pres?.id === pr.id}
                      onClick={() => setPresentationId(pr.id)}
                    >
                      {pr.name}
                    </ChoiceChip>
                  ))}
                </div>
              </FieldGroup>
            )}

            {product.baseUnit === 'kg' && !byPackage && <ScaleCaptureBar onUseWeight={setQty} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={
                  byPackage
                    ? `¿Cuántas? (${pres.name})`
                    : unit === 'kg'
                      ? '¿Cuántos kilos?'
                      : '¿Cuántas piezas?'
                }
                hint={
                  byPackage && qtyMilli ? `Son ${formatQty(qtyMilli, product.baseUnit)}` : undefined
                }
              >
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  placeholder={byPackage ? '1' : unit === 'kg' ? '12.500' : '24'}
                  className="field-control numerals text-3xl font-bold"
                />
              </Field>
              <Field
                label="¿Cuánto pagaste en total? (opcional)"
                hint={
                  typedCost === null
                    ? 'Escribe solo el número, por ejemplo 1500.'
                    : typedCost !== undefined && qtyMilli
                      ? `Sale a ${formatMxn(divRoundHalfUp(typedCost * MILLI_PER_UNIT, qtyMilli))} por ${unit}`
                      : lastCost !== null
                        ? `Vacío: se usa el último costo, ${formatMxn(lastCost)} por ${unit}.`
                        : 'Sin el costo no se puede calcular la ganancia.'
                }
              >
                <input
                  type="text"
                  inputMode="decimal"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder={
                    current && lastCost !== null ? (current.costTotalCents / 100).toFixed(2) : ''
                  }
                  className="field-control numerals text-3xl font-bold"
                />
              </Field>
            </div>

            <Button disabled={!current} onClick={addLine} className="w-full">
              <Plus className="h-4 w-4" />
              Agregar y anotar otro producto
            </Button>
          </>
        )}

        <Field label="¿Quién lo trajo? (opcional)">
          {newSupplier === null ? (
            <select
              value={supplierId}
              onChange={(e) =>
                e.target.value === 'new' ? setNewSupplier('') : setSupplierId(e.target.value)
              }
              className="field-control"
            >
              <option value="">Sin proveedor</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
              <option value="new">Agregar uno nuevo…</option>
            </select>
          ) : (
            <input
              type="text"
              autoFocus
              value={newSupplier}
              onChange={(e) => setNewSupplier(e.target.value)}
              onBlur={() => newSupplier.trim() === '' && setNewSupplier(null)}
              placeholder="Nombre del proveedor"
              className="field-control"
            />
          )}
        </Field>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <span className="text-sm text-ink-muted">
          {total > 0 && (
            <>
              Total{' '}
              <span className="numerals ml-1 text-3xl font-bold text-ink">{formatMxn(total)}</span>
            </>
          )}
        </span>
        <span className="flex gap-2">
          <Button variant="ghost" size="lg" onClick={onDone}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={all.length === 0 || saving}>
            {saving ? 'Guardando…' : 'Guardar compra'}
          </Button>
        </span>
      </div>
    </form>
  );
}
