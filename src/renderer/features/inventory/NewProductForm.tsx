import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { CategoryDto, ProductDto } from '../../../application/types';
import { type BaseUnit, parsePesosToCents, parseQtyToMilli } from '../../../domain/format';
import { MILLI_PER_UNIT } from '../../../domain/money';
import { posClient } from '../../api';
import { Button, Field, IconButton, SegmentedControl } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

interface NewProductFormProps {
  categories: CategoryDto[];
  editingProduct?: ProductDto | null | undefined;
  scannedBarcode?: string | undefined;
  onCancelEdit?: (() => void) | undefined;
  onSuccess: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

interface DraftPresentation {
  id?: string | undefined;
  name: string;
  qtyInput: string;
  isVariable: boolean;
  barcode: string;
}

export function NewProductForm({
  categories,
  editingProduct,
  scannedBarcode,
  onCancelEdit,
  onSuccess,
  onNotify,
}: NewProductFormProps): React.JSX.Element {
  const [name, setName] = useState<string>(editingProduct?.name ?? '');
  const [barcode, setBarcode] = useState<string>(editingProduct?.barcode ?? scannedBarcode ?? '');
  const [categoryId, setCategoryId] = useState<string>(
    editingProduct?.categoryId ?? categories[0]?.id ?? '',
  );
  const [baseUnit, setBaseUnit] = useState<BaseUnit>(editingProduct?.baseUnit ?? 'kg');
  const [retailInput, setRetailInput] = useState<string>(
    editingProduct ? (editingProduct.retailPriceCents / 100).toFixed(2) : '',
  );
  const [wholesaleInput, setWholesaleInput] = useState<string>(
    editingProduct ? (editingProduct.wholesalePriceCents / 100).toFixed(2) : '',
  );
  const [minStockInput, setMinStockInput] = useState<string>(
    editingProduct ? String(editingProduct.minStockMilli / MILLI_PER_UNIT) : '5',
  );
  const [maxDaysInput, setMaxDaysInput] = useState<string>(
    editingProduct
      ? editingProduct.maxDaysInStock !== null
        ? String(editingProduct.maxDaysInStock)
        : ''
      : '4',
  );
  const [fastKey, setFastKey] = useState<boolean>(editingProduct?.fastKey ?? true);
  const [presentations, setPresentations] = useState<DraftPresentation[]>(() =>
    editingProduct
      ? editingProduct.presentations.map((pr) => ({
          id: pr.id,
          name: pr.name,
          qtyInput: pr.qtyMilli !== null ? String(pr.qtyMilli / MILLI_PER_UNIT) : '',
          isVariable: pr.qtyMilli === null,
          barcode: pr.barcode ?? '',
        }))
      : [],
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (scannedBarcode) setBarcode(scannedBarcode);
  }, [scannedBarcode]);

  const updatePres = (idx: number, patch: Partial<DraftPresentation>) =>
    setPresentations((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const maxDays = maxDaysInput.trim() === '' ? null : parseInt(maxDaysInput.trim(), 10);
      await posClient.upsertProduct({
        ...(editingProduct ? { id: editingProduct.id } : {}),
        name: name.trim(),
        barcode: barcode.trim() || null,
        categoryId: categoryId || null,
        baseUnit,
        retailPriceCents: parsePesosToCents(retailInput),
        wholesalePriceCents: parsePesosToCents(wholesaleInput.trim() || retailInput),
        minStockMilli: minStockInput.trim() === '' ? 0 : parseQtyToMilli(minStockInput),
        maxDaysInStock: maxDays !== null && Number.isFinite(maxDays) && maxDays > 0 ? maxDays : null,
        fastKey,
        presentations: presentations
          .filter((pr) => pr.name.trim() !== '')
          .map((pr) => ({
            ...(pr.id ? { id: pr.id } : {}),
            name: pr.name.trim(),
            qtyMilli: pr.isVariable ? null : parseQtyToMilli(pr.qtyInput),
            barcode: pr.barcode.trim() || null,
          })),
      });
      onNotify(
        editingProduct
          ? `Cambios guardados en ${name.trim()}`
          : `${name.trim()} ya está en el catálogo`,
      );
      setName('');
      setBarcode('');
      setPresentations([]);
      await onSuccess();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const unitWord = baseUnit === 'kg' ? 'kilo' : 'pieza';

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="mx-auto max-w-3xl rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold text-ink">
          {editingProduct ? `Editar producto: ${editingProduct.name}` : 'Nuevo producto'}
        </h2>
        {editingProduct && onCancelEdit && (
          <Button size="sm" variant="ghost" onClick={onCancelEdit}>
            Cancelar edición
          </Button>
        )}
      </div>

      <div className="mt-5 space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Nombre">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Filete de róbalo, ostión en concha…"
              className="field-control font-bold"
            />
          </Field>
          <Field label="Categoría">
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="field-control">
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Se vende por">
            <SegmentedControl<BaseUnit>
              label="Unidad"
              value={baseUnit}
              onChange={setBaseUnit}
              className="flex w-full"
              options={[
                { value: 'kg', label: 'Kilo' },
                { value: 'piece', label: 'Pieza' },
              ]}
            />
          </Field>
          <Field label={`Precio menudeo por ${unitWord}`}>
            <input type="text" inputMode="decimal" required value={retailInput} onChange={(e) => setRetailInput(e.target.value)} placeholder="200.00" className="field-control numerals text-2xl font-bold text-cobalt" />
          </Field>
          <Field label={`Precio mayoreo por ${unitWord}`} hint="Vacío: igual que menudeo.">
            <input type="text" inputMode="decimal" value={wholesaleInput} onChange={(e) => setWholesaleInput(e.target.value)} placeholder="180.00" className="field-control numerals text-2xl font-bold" />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Avisar cuando queden menos de" hint={baseUnit === 'kg' ? 'kilos' : 'piezas'}>
            <input type="text" inputMode="decimal" value={minStockInput} onChange={(e) => setMinStockInput(e.target.value)} className="field-control" />
          </Field>
          <Field label="Días máximos en refri" hint="Vacío si no caduca pronto.">
            <input type="number" min={1} value={maxDaysInput} onChange={(e) => setMaxDaysInput(e.target.value)} className="field-control" />
          </Field>
          <Field label="Código de barras" hint="Pasa el lector aquí o escríbelo.">
            <input type="text" value={barcode} onChange={(e) => setBarcode(e.target.value)} className="field-control" />
          </Field>
        </div>

        <fieldset className="rounded-xl border border-line p-4">
          <legend className="px-1 text-[13px] font-bold text-ink-muted">Cajas, bolsas y medios kilos</legend>
          {presentations.length === 0 && (
            <p className="text-sm text-ink-muted">Opcional. Sirven para vender o comprar en paquete.</p>
          )}
          <div className="space-y-2">
            {presentations.map((pr, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  aria-label="Nombre de la presentación"
                  value={pr.name}
                  onChange={(e) => updatePres(idx, { name: e.target.value })}
                  placeholder="Caja 12 kg"
                  className="field-control min-w-36 flex-1"
                />
                <label className="flex items-center gap-1.5 text-sm text-ink">
                  <input type="checkbox" checked={pr.isVariable} onChange={(e) => updatePres(idx, { isVariable: e.target.checked })} className="h-4 w-4 accent-cobalt" />
                  Peso variable
                </label>
                {!pr.isVariable && (
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Cantidad que trae"
                    value={pr.qtyInput}
                    onChange={(e) => updatePres(idx, { qtyInput: e.target.value })}
                    placeholder={baseUnit === 'kg' ? 'kg' : 'pzas'}
                    className="field-control w-20"
                  />
                )}
                <input
                  type="text"
                  aria-label="Código de barras de la presentación"
                  value={pr.barcode}
                  onChange={(e) => updatePres(idx, { barcode: e.target.value })}
                  placeholder="Código caja (opc.)"
                  className="field-control w-36"
                />
                <IconButton label="Quitar presentación" tone="danger" onClick={() => setPresentations((prev) => prev.filter((_, i) => i !== idx))}>
                  <X className="h-4 w-4" />
                </IconButton>
              </div>
            ))}
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="mt-2"
            onClick={() =>
              setPresentations((prev) => [...prev, { name: '', qtyInput: '', isVariable: false, barcode: '' }])
            }
          >
            <Plus className="h-4 w-4" />
            Agregar presentación
          </Button>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={fastKey} onChange={(e) => setFastKey(e.target.checked)} className="h-4 w-4 accent-cobalt" />
            Mostrar en "Más vendidos"
          </label>
          <Button type="submit" variant="primary" size="lg" disabled={saving || name.trim() === '' || retailInput.trim() === ''}>
            {saving ? 'Guardando…' : editingProduct ? 'Guardar cambios' : 'Guardar producto'}
          </Button>
        </div>
      </div>
    </form>
  );
}
