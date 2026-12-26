import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { CategoryDto, ProductDto } from '../../../application/types';
import type { BaseUnit } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, FieldGroup, SegmentedControl } from '../../components/ui/controls';
import { Modal } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { MoreOptions } from './MoreOptions';
import { PictureField } from './PictureField';
import { draftFromProduct, draftToInput, type ProductDraft } from './product-draft';

/** Everything about a product in one place: to register it, change its price or stop selling it. */
export function ProductForm({
  product,
  categories,
  workerId,
  scannedBarcode,
  onClose,
  onRefresh,
  onNotify,
}: {
  /** null registers a new one. */
  product: ProductDto | null;
  categories: CategoryDto[];
  workerId: string;
  scannedBarcode: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [draft, setDraft] = useState<ProductDraft>(() => draftFromProduct(product, scannedBarcode));
  const [showMore, setShowMore] = useState(scannedBarcode !== '');
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<ProductDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    if (!scannedBarcode) return;
    setDraft((prev) => ({ ...prev, barcode: scannedBarcode }));
    setShowMore(true);
  }, [scannedBarcode]);

  const categoryName = categories.find((c) => c.id === draft.categoryId)?.name;
  const isKg = draft.baseUnit === 'kg';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      let categoryId = draft.categoryId;
      if (newCategory?.trim()) categoryId = (await posClient.createCategory(newCategory.trim())).id;
      const saved = await posClient.upsertProduct(
        draftToInput({ ...draft, categoryId }, product, workerId),
      );
      await onRefresh();
      onNotify(product ? `Cambios guardados en ${saved.name}` : `Agregaste ${saved.name}`);
      onClose();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!product) return;
    try {
      await posClient.archiveProduct(product.id, workerId);
      await onRefresh();
      onNotify(`${product.name} ya no se vende`);
      onClose();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Modal
      title={product ? product.name : 'Nuevo producto'}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={(e) => void save(e)}>
        <div className="grid gap-6 sm:grid-cols-[172px_minmax(0,1fr)]">
          <PictureField
            draft={draft}
            set={set}
            productId={product?.id}
            photoAt={product?.photoAt ?? null}
            categoryName={categoryName}
            onNotify={onNotify}
          />

          <div className="space-y-4">
            <Field label="Nombre">
              <input
                type="text"
                required
                autoFocus={product === null}
                value={draft.name}
                onChange={(e) => set({ name: e.target.value })}
                placeholder="Camarón gigante, pulpo, salsa…"
                className="field-control text-lg font-bold"
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label={`Precio por ${isKg ? 'kilo' : 'pieza'}`}>
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus={product !== null}
                  onFocus={(e) => e.target.select()}
                  value={draft.retail}
                  onChange={(e) => set({ retail: e.target.value })}
                  placeholder="200"
                  className="field-control numerals text-3xl font-bold text-pino"
                />
              </Field>
              <Field label="Precio de mayoreo">
                <input
                  type="text"
                  inputMode="decimal"
                  onFocus={(e) => e.target.select()}
                  value={draft.wholesale}
                  onChange={(e) => set({ wholesale: e.target.value })}
                  placeholder="El mismo"
                  className="field-control numerals text-3xl font-bold text-azul"
                />
              </Field>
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
              <Field label={isKg ? 'Kilos que hay' : 'Piezas que hay'}>
                <input
                  type="text"
                  inputMode="decimal"
                  onFocus={(e) => e.target.select()}
                  value={draft.stock}
                  onChange={(e) => set({ stock: e.target.value })}
                  placeholder={isKg ? '10' : '12'}
                  className="field-control numerals text-3xl font-bold"
                />
              </Field>
            </div>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={showMore}
          onClick={() => setShowMore((v) => !v)}
          className="mt-6 flex w-full items-center justify-between border-t border-line pt-4 text-left font-bold text-ink"
        >
          Más opciones
          <ChevronDown
            className={`h-5 w-5 text-ink-muted transition-transform ${showMore ? 'rotate-180' : ''}`}
          />
        </button>
        {showMore && (
          <MoreOptions
            draft={draft}
            set={set}
            categories={categories}
            newCategory={newCategory}
            onNewCategory={setNewCategory}
            onRemove={product ? remove : null}
          />
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <Button variant="ghost" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={saving || !draft.name.trim()}
          >
            {saving ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
