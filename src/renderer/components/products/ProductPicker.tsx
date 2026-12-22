import React, { useState } from 'react';
import type { ProductDto } from '../../../application/types';
import { formatQty } from '../../../domain/format';
import { Modal } from '../ui/Modal';
import { ProductPicture } from './ProductPicture';
import { searchProducts } from './product-search';

/** Choose a product by its picture instead of from a long list. */
export function ProductPicker({
  products,
  value,
  onChange,
  compact = false,
}: {
  products: ProductDto[];
  value: string;
  onChange: (productId: string) => void;
  compact?: boolean | undefined;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const product = products.find((p) => p.id === value);
  const shown = searchProducts(products, query);

  const choose = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery('');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex w-full min-w-0 items-center gap-3 rounded-xl border border-line bg-surface text-left transition-colors hover:border-cobalt ${
          compact ? 'p-1.5 pr-3' : 'p-2.5 pr-4'
        }`}
      >
        {product ? (
          <>
            <ProductPicture product={product} size={compact ? 'sm' : 'md'} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold text-ink">{product.name}</span>
              <span className="block text-[13px] text-ink-muted">
                Hay {formatQty(product.stockMilli, product.baseUnit)}
                {!compact && product.fridgeName ? ` en ${product.fridgeName}` : ''}
              </span>
            </span>
          </>
        ) : (
          <span className={`flex-1 text-ink-muted ${compact ? 'px-2 py-2' : 'px-2 py-4'}`}>
            Elige un producto
          </span>
        )}
        <span className="shrink-0 text-sm font-bold text-cobalt">
          {product ? 'Cambiar' : 'Elegir'}
        </span>
      </button>

      {open && (
        <Modal title="Elige el producto" onClose={() => setOpen(false)} maxWidthClass="max-w-2xl">
          <input
            type="search"
            autoFocus
            aria-label="Buscar producto"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              if (shown[0]) choose(shown[0].id);
            }}
            placeholder="Buscar por nombre"
            className="field-control"
          />
          <ul className="mt-3 grid max-h-[56vh] grid-cols-[repeat(auto-fill,minmax(172px,1fr))] gap-2 overflow-y-auto p-0.5">
            {shown.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => choose(p.id)}
                  className={`flex h-full w-full flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-colors ${
                    p.id === value
                      ? 'border-cobalt bg-cobalt-wash'
                      : 'border-line hover:border-cobalt'
                  }`}
                >
                  <ProductPicture product={p} />
                  <span className="text-sm leading-tight font-bold text-ink">{p.name}</span>
                  <span className="text-[13px] text-ink-muted">
                    Hay {formatQty(p.stockMilli, p.baseUnit)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {shown.length === 0 && (
            <p className="py-8 text-center text-sm text-ink-muted">Ningún producto se llama así.</p>
          )}
        </Modal>
      )}
    </>
  );
}
