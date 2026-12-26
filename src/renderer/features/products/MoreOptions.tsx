import React, { useState } from 'react';
import type { CategoryDto } from '../../../application/types';
import { Button, Field } from '../../components/ui/controls';
import type { ProductDraft } from './product-draft';

/** Everything about a product that can wait or never be filled in. */
export function MoreOptions({
  draft,
  set,
  categories,
  newCategory,
  onNewCategory,
  onRemove,
}: {
  draft: ProductDraft;
  set: (patch: Partial<ProductDraft>) => void;
  categories: CategoryDto[];
  /** null while choosing from the list; text while writing a new one. */
  newCategory: string | null;
  onNewCategory: (name: string | null) => void;
  /** null for a product that does not exist yet. */
  onRemove: (() => Promise<void>) | null;
}): React.JSX.Element {
  const [removing, setRemoving] = useState(false);
  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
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
        <Field label="Código de barras" hint="Pasa el producto por el lector y se llena solo.">
          <input
            type="text"
            data-scan-field
            value={draft.barcode}
            onChange={(e) => set({ barcode: e.target.value })}
            className="field-control"
          />
        </Field>
      </div>

      <label className="flex min-h-10 items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          checked={draft.favorite}
          onChange={(e) => set({ favorite: e.target.checked })}
          className="h-5 w-5 accent-pino"
        />
        Mostrarlo en Favoritos, lo primero que se ve al vender
      </label>

      {onRemove &&
        (removing ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-chile-wash px-4 py-3">
            <p className="min-w-52 flex-1 text-sm text-ink">
              Deja de aparecer para vender. Sus ventas anteriores no se borran.
            </p>
            <Button variant="danger" onClick={() => void onRemove()}>
              Sí, quitarlo
            </Button>
            <Button variant="ghost" onClick={() => setRemoving(false)}>
              No
            </Button>
          </div>
        ) : (
          <Button variant="ghost" className="-ml-4 text-chile" onClick={() => setRemoving(true)}>
            Ya no vendo este producto
          </Button>
        ))}
    </div>
  );
}
