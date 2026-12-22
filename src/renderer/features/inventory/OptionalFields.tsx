import React from 'react';
import type { CategoryDto } from '../../../application/types';
import { Field } from '../../components/ui/controls';
import { PresentationsEditor } from './PresentationsEditor';
import type { ProductDraft } from './product-draft';

/** Everything about a product that can wait or never be filled in. */
export function OptionalFields({
  draft,
  set,
  categories,
  newCategory,
  onNewCategory,
}: {
  draft: ProductDraft;
  set: (patch: Partial<ProductDraft>) => void;
  categories: CategoryDto[];
  /** null while choosing from the list; text while writing a new one. */
  newCategory: string | null;
  onNewCategory: (name: string | null) => void;
}): React.JSX.Element {
  const unit = draft.baseUnit === 'kg' ? 'kilo' : 'pieza';
  return (
    <div className="mt-4 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Precio de mayoreo por ${unit}`} hint="Vacío: igual que menudeo.">
          <input
            type="text"
            inputMode="decimal"
            value={draft.wholesale}
            onChange={(e) => set({ wholesale: e.target.value })}
            className="field-control numerals text-2xl font-bold"
          />
        </Field>
        <Field label="Código de barras" hint="Pasa el producto por el lector y se llena solo.">
          <input
            type="text"
            data-scan-field
            value={draft.barcode}
            onChange={(e) => set({ barcode: e.target.value })}
            className="field-control"
          />
        </Field>
        <Field label="Categoría">
          {newCategory === null ? (
            <select
              value={draft.categoryId}
              onChange={(e) =>
                e.target.value === 'new' ? onNewCategory('') : set({ categoryId: e.target.value })
              }
              className="field-control"
            >
              <option value="">Sin categoría</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="new">Agregar una nueva…</option>
            </select>
          ) : (
            <input
              type="text"
              autoFocus
              value={newCategory}
              onChange={(e) => onNewCategory(e.target.value)}
              onBlur={() => newCategory.trim() === '' && onNewCategory(null)}
              placeholder="Nombre de la categoría nueva"
              className="field-control"
            />
          )}
        </Field>
        <Field
          label={`Va en "Por surtir" cuando queden menos de`}
          hint={`En ${draft.baseUnit === 'kg' ? 'kilos' : 'piezas'}. Vacío: solo cuando se acabe.`}
        >
          <input
            type="text"
            inputMode="decimal"
            value={draft.minStock}
            onChange={(e) => set({ minStock: e.target.value })}
            className="field-control"
          />
        </Field>
      </div>

      <PresentationsEditor
        value={draft.presentations}
        baseUnit={draft.baseUnit}
        onChange={(presentations) => set({ presentations })}
      />

      <label className="flex min-h-10 items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          checked={draft.favorite}
          onChange={(e) => set({ favorite: e.target.checked })}
          className="h-5 w-5 accent-cobalt"
        />
        Mostrarlo en Favoritos, lo primero que se ve al vender
      </label>
    </div>
  );
}
