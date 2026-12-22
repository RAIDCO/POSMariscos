import React, { useEffect, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import type { FridgeDto } from '../../../application/store-types';
import type { CategoryDto, ProductDto } from '../../../application/types';
import type { BaseUnit } from '../../../domain/format';
import { resolveProductIcon } from '../../../domain/product-icons';
import { posClient } from '../../api';
import { ProductArt } from '../../components/art/ProductArt';
import type { Notify } from '../../components/layout/navigation-types';
import {
  Button,
  ChoiceChip,
  Field,
  FieldGroup,
  PinInput,
  SegmentedControl,
} from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { FridgeModal } from './FridgeModal';
import { IconPicker } from './IconPicker';
import { OptionalFields } from './OptionalFields';
import { changesPrice, draftFromProduct, draftToInput, type ProductDraft } from './product-draft';

export function ProductForm({
  product,
  categories,
  fridges,
  workerId,
  scannedBarcode,
  onSaved,
  onCancel,
  onRefresh,
  onNotify,
}: {
  /** null registers a new one. */
  product: ProductDto | null;
  categories: CategoryDto[];
  fridges: FridgeDto[];
  workerId: string;
  scannedBarcode: string;
  onSaved: (productId: string) => Promise<void>;
  onCancel: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [draft, setDraft] = useState<ProductDraft>(() => draftFromProduct(product, scannedBarcode));
  const [showMore, setShowMore] = useState(product !== null || scannedBarcode !== '');
  const [dialog, setDialog] = useState<'icon' | 'fridge' | null>(null);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<ProductDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    if (!scannedBarcode) return;
    setDraft((prev) => ({ ...prev, barcode: scannedBarcode }));
    setShowMore(true);
  }, [scannedBarcode]);

  const categoryName = categories.find((c) => c.id === draft.categoryId)?.name;
  const unit = draft.baseUnit === 'kg' ? 'kilo' : 'pieza';
  const needsPin = changesPrice(draft, product);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      let categoryId = draft.categoryId;
      if (newCategory?.trim()) categoryId = (await posClient.createCategory(newCategory.trim())).id;
      const saved = await posClient.upsertProduct({
        ...draftToInput({ ...draft, categoryId }, product?.id),
        ...(needsPin ? { workerId, pin } : {}),
      });
      onNotify(product ? `Cambios guardados en ${saved.name}` : `${saved.name} ya se puede vender`);
      await onSaved(saved.id);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void save(e)}
      className="mx-auto max-w-3xl rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <h2 className="text-xl font-extrabold text-ink">
        {product ? `Editar ${product.name}` : 'Nuevo producto'}
      </h2>

      <div className="mt-5 grid gap-6 sm:grid-cols-[150px_minmax(0,1fr)]">
        <div>
          <button
            type="button"
            onClick={() => setDialog('icon')}
            aria-label="Cambiar el dibujo"
            className="grid aspect-square w-full max-w-[150px] place-items-center rounded-2xl bg-hielo transition-colors hover:bg-cobalt-wash"
          >
            <ProductArt
              icon={resolveProductIcon({
                name: draft.name,
                icon: draft.icon,
                categoryName,
              })}
              className="h-[70%] w-[70%]"
            />
          </button>
          <Button
            size="sm"
            variant="ghost"
            className="mt-1 w-full max-w-[150px]"
            onClick={() => setDialog('icon')}
          >
            Cambiar dibujo
          </Button>
        </div>

        <div className="space-y-5">
          <Field label="Nombre">
            <input
              type="text"
              required
              autoFocus
              value={draft.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="Camarón gigante, pulpo, salsa…"
              className="field-control text-lg font-bold"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <FieldGroup label="Se vende por">
              <SegmentedControl<BaseUnit>
                label="Unidad"
                value={draft.baseUnit}
                onChange={(baseUnit) => set({ baseUnit })}
                className="flex w-full"
                options={[
                  { value: 'kg', label: 'Kilo' },
                  { value: 'piece', label: 'Pieza' },
                ]}
              />
            </FieldGroup>
            <Field label={`Precio por ${unit}`}>
              <input
                type="text"
                inputMode="decimal"
                required
                value={draft.retail}
                onChange={(e) => set({ retail: e.target.value })}
                placeholder="200"
                className="field-control numerals text-2xl font-bold text-cobalt"
              />
            </Field>
          </div>

          <FieldGroup label="¿En qué refri va? (opcional)">
            <div className="flex flex-wrap gap-1.5">
              {fridges.map((f) => (
                <ChoiceChip
                  key={f.id}
                  selected={draft.fridgeId === f.id}
                  onClick={() => set({ fridgeId: draft.fridgeId === f.id ? null : f.id })}
                >
                  {f.name}
                </ChoiceChip>
              ))}
              <Button variant="ghost" onClick={() => setDialog('fridge')}>
                <Plus className="h-4 w-4" />
                Otro refri
              </Button>
            </div>
          </FieldGroup>
        </div>
      </div>

      <button
        type="button"
        aria-expanded={showMore}
        onClick={() => setShowMore((v) => !v)}
        className="mt-6 flex w-full items-center justify-between border-t border-line pt-4 text-left font-bold text-ink"
      >
        Más datos, todos opcionales
        <ChevronDown
          className={`h-5 w-5 text-ink-muted transition-transform ${showMore ? 'rotate-180' : ''}`}
        />
      </button>

      {showMore && (
        <OptionalFields
          draft={draft}
          set={set}
          categories={categories}
          newCategory={newCategory}
          onNewCategory={setNewCategory}
        />
      )}

      <div className="mt-6 flex flex-wrap items-end justify-end gap-2 border-t border-line pt-4">
        {needsPin && (
          <Field label="PIN del encargado, porque cambia el precio" className="mr-auto">
            <PinInput value={pin} onChange={setPin} />
          </Field>
        )}
        <Button variant="ghost" size="lg" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={
            saving || !draft.name.trim() || !draft.retail.trim() || (needsPin && !pin.trim())
          }
        >
          {saving ? 'Guardando…' : product ? 'Guardar cambios' : 'Guardar producto'}
        </Button>
      </div>

      {dialog === 'icon' && (
        <IconPicker
          name={draft.name}
          value={draft.icon}
          onChange={(icon) => set({ icon })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'fridge' && (
        <FridgeModal
          fridge={null}
          suggestedName={`Refri ${fridges.length + 1}`}
          productCount={0}
          onSaved={(f) => set({ fridgeId: f.id })}
          onClose={() => setDialog(null)}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}
    </form>
  );
}
