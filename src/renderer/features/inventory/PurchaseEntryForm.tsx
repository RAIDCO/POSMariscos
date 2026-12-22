import React, { useEffect, useState } from 'react';
import type { ProductDto, SupplierDto } from '../../../application/types';
import { formatMxn, formatQty, parsePesosToCents, parseQtyToMilli } from '../../../domain/format';
import { divRoundHalfUp, MILLI_PER_UNIT } from '../../../domain/money';
import { posClient } from '../../api';
import { InlineScaleCaptureBar } from '../../components/hardware/ScaleCaptureBar';
import { Button, Field, SegmentedControl } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

interface PurchaseEntryFormProps {
  products: ProductDto[];
  suppliers: SupplierDto[];
  initialProductId: string;
  onSuccess: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

type PurchaseMode = 'direct' | 'fixed_box' | 'variable_box';

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function PurchaseEntryForm({
  products,
  suppliers,
  initialProductId,
  onSuccess,
  onNotify,
}: PurchaseEntryFormProps): React.JSX.Element {
  const [supplierId, setSupplierId] = useState<string>('');
  const [productId, setProductId] = useState<string>(initialProductId || (products[0]?.id ?? ''));
  const [mode, setMode] = useState<PurchaseMode>('direct');
  const [presentationId, setPresentationId] = useState<string>('');
  const [boxCountInput, setBoxCountInput] = useState<string>('1');
  const [qtyInput, setQtyInput] = useState<string>('');
  const [costInput, setCostInput] = useState<string>('');
  const [expiresAt, setExpiresAt] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialProductId) setProductId(initialProductId);
  }, [initialProductId]);

  const product = products.find((p) => p.id === productId) ?? products[0];
  const fixedPres = product?.presentations.filter((pr) => pr.qtyMilli !== null) ?? [];
  const variablePres = product?.presentations.filter((pr) => pr.qtyMilli === null) ?? [];
  const unit = product?.baseUnit === 'kg' ? 'kg' : 'pza';
  const effectiveMode: PurchaseMode = mode === 'fixed_box' && fixedPres.length === 0 ? 'direct' : mode;

  const selectedFixed = fixedPres.find((pr) => pr.id === presentationId) ?? fixedPres[0];
  const qtyMilli =
    effectiveMode === 'fixed_box'
      ? safe(() => Math.max(1, parseInt(boxCountInput || '1', 10)) * (selectedFixed?.qtyMilli ?? 0), 0)
      : safe(() => parseQtyToMilli(qtyInput), 0);
  const costCents = safe(() => parsePesosToCents(costInput.replace(/[$,]/g, '')), -1);
  const unitCostCents = qtyMilli > 0 && costCents >= 0 ? divRoundHalfUp(costCents * MILLI_PER_UNIT, qtyMilli) : null;
  const ready = Boolean(product) && qtyMilli > 0 && costCents >= 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !ready || saving) return;
    const presId =
      effectiveMode === 'fixed_box'
        ? (selectedFixed?.id ?? null)
        : effectiveMode === 'variable_box'
          ? (variablePres.find((pr) => pr.id === presentationId)?.id ?? variablePres[0]?.id ?? null)
          : null;
    setSaving(true);
    try {
      await posClient.receivePurchase({
        supplierId: supplierId || null,
        lines: [
          {
            productId: product.id,
            presentationId: presId,
            qtyMilli,
            costTotalCents: costCents,
            expiresAt: expiresAt.trim() || null,
          },
        ],
      });
      onNotify(`Compra guardada: ${formatQty(qtyMilli, product.baseUnit)} de ${product.name}`);
      setQtyInput('');
      setCostInput('');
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
      className="mx-auto max-w-3xl rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <h2 className="text-xl font-extrabold text-ink">Registrar compra</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Cada compra entra al refri como un lote nuevo. El costo por {unit} se calcula solo.
      </p>

      <div className="mt-5 space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Producto">
            <select
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setPresentationId('');
              }}
              className="field-control font-bold"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.baseUnit === 'kg' ? 'kg' : 'pza'})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Proveedor">
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="field-control">
              <option value="">Mercado o sin proveedor</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="¿Cómo llegó?">
          <SegmentedControl<PurchaseMode>
            label="Forma de compra"
            value={effectiveMode}
            onChange={setMode}
            className="flex w-full"
            options={[
              { value: 'direct', label: `Por ${unit === 'kg' ? 'kilo' : 'pieza'}` },
              { value: 'fixed_box', label: 'Caja de peso fijo', disabled: fixedPres.length === 0 },
              { value: 'variable_box', label: 'Caja de peso variable' },
            ]}
          />
        </Field>

        {effectiveMode === 'fixed_box' ? (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Caja">
              <select
                value={selectedFixed?.id ?? ''}
                onChange={(e) => setPresentationId(e.target.value)}
                className="field-control"
              >
                {fixedPres.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Cuántas cajas">
              <input
                type="number"
                min={1}
                value={boxCountInput}
                onChange={(e) => setBoxCountInput(e.target.value)}
                className="field-control numerals text-2xl font-bold"
              />
            </Field>
          </div>
        ) : (
          <div className="space-y-3">
            {product?.baseUnit === 'kg' && (
              <InlineScaleCaptureBar label="Peso en báscula" onApplyWeightKg={setQtyInput} />
            )}
            <Field
              label={effectiveMode === 'variable_box' ? 'Peso real de la caja (kg)' : `Cantidad (${unit})`}
            >
              <input
                type="text"
                inputMode="decimal"
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
                placeholder={unit === 'kg' ? '9.850' : '24'}
                className="field-control numerals text-2xl font-bold"
              />
            </Field>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Pagaste en total">
            <input
              type="text"
              inputMode="decimal"
              value={costInput}
              onChange={(e) => setCostInput(e.target.value)}
              placeholder="1500.00"
              className="field-control numerals text-2xl font-bold"
            />
          </Field>
          <Field label="Caduca (opcional)">
            <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="field-control" />
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-sm text-ink-muted">
            {product && qtyMilli > 0 ? (
              <>
                Entran <strong className="text-ink">{formatQty(qtyMilli, product.baseUnit)}</strong>
                {unitCostCents !== null && (
                  <>
                    {' '}a <strong className="text-ink">{formatMxn(unitCostCents)}</strong> por {unit}
                  </>
                )}
              </>
            ) : (
              'Escribe la cantidad y lo que pagaste.'
            )}
          </p>
          <Button type="submit" variant="primary" size="lg" disabled={!ready || saving}>
            {saving ? 'Guardando…' : 'Guardar compra'}
          </Button>
        </div>
      </div>
    </form>
  );
}
