import React, { useState } from 'react';
import { ICON_GROUPS, type ProductIconId } from '../../../domain/product-icons';
import { ProductArt } from '../../components/art/ProductArt';
import { plainText } from '../../components/products/product-search';
import { Modal } from '../../components/ui/Modal';

/** Every drawing, shelf by shelf. Typing leaves the ones that match, or the whole shelf named. */
export function IconPicker({
  value,
  onChoose,
  onClose,
}: {
  value: string | null;
  onChoose: (icon: ProductIconId) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [query, setQuery] = useState('');
  const wanted = plainText(query);
  const groups = ICON_GROUPS.map((group) => ({
    label: group.label,
    icons: group.icons.filter(
      (icon) =>
        plainText(icon.label).includes(wanted) ||
        (wanted.length > 2 && plainText(group.label).includes(wanted)),
    ),
  })).filter((group) => group.icons.length > 0);

  return (
    <Modal title="Elige un dibujo" onClose={onClose} maxWidthClass="max-w-3xl">
      <input
        type="search"
        autoFocus
        aria-label="Buscar dibujo"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        placeholder="Buscar: salsa, pescado, lata…"
        className="field-control"
      />
      <div className="mt-3 h-[58vh] overflow-y-auto pr-1">
        {groups.map((group) => (
          <section key={group.label} className="mb-4">
            <h3 className="mb-1.5 text-sm font-extrabold text-ink">{group.label}</h3>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(98px,1fr))] gap-1.5">
              {group.icons.map((icon) => (
                <button
                  key={icon.id}
                  type="button"
                  aria-pressed={icon.id === value}
                  onClick={() => onChoose(icon.id)}
                  className={`press flex flex-col items-center gap-1 rounded-xl border-2 p-2 text-center text-[13px] leading-tight font-bold ${
                    icon.id === value
                      ? 'border-pino bg-pino-wash text-pino'
                      : 'border-transparent text-ink-muted hover:bg-hielo hover:text-ink'
                  }`}
                >
                  <ProductArt icon={icon.id} className="h-14 w-14" />
                  {icon.label}
                </button>
              ))}
            </div>
          </section>
        ))}
        {groups.length === 0 && (
          <p className="py-10 text-center text-sm text-ink-muted">
            No hay un dibujo así. Puedes tomarle una foto al producto.
          </p>
        )}
      </div>
    </Modal>
  );
}
