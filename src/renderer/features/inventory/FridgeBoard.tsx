import React, { useState } from 'react';
import { GripVertical, PencilLine, Plus } from 'lucide-react';
import type { FridgeDto } from '../../../application/store-types';
import type { ProductDto } from '../../../application/types';
import { formatQty } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { ProductPicture } from '../../components/products/ProductPicture';
import { IconButton } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { FridgeModal } from './FridgeModal';

const DRAG_TYPE = 'application/x-mariscos-product';

/** The shop's fridges as they stand in the back: what is in each one, and drag to move it. */
export function FridgeBoard({
  fridges,
  products,
  onOpenProduct,
  onRefresh,
  onNotify,
}: {
  fridges: FridgeDto[];
  products: ProductDto[];
  onOpenProduct: (productId: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [editing, setEditing] = useState<FridgeDto | 'new' | null>(null);
  const loose = products.filter((p) => !p.fridgeId);

  const move = async (productId: string, fridge: FridgeDto | null) => {
    const product = products.find((p) => p.id === productId);
    if (!product || product.fridgeId === (fridge?.id ?? null)) return;
    try {
      await posClient.setProductFridge(productId, fridge?.id ?? null);
      await onRefresh();
      onNotify(
        fridge ? `${product.name} ahora está en ${fridge.name}` : `${product.name} quedó sin refri`,
      );
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <p className="mb-4 text-sm text-ink-muted">
        Arrastra un producto para cambiarlo de refri, o tócalo para ver sus datos.
      </p>
      <div className="flex flex-col items-start gap-4 lg:flex-row">
        <div className="grid w-full flex-1 grid-cols-[repeat(auto-fill,minmax(250px,1fr))] items-start gap-4">
          {fridges.map((fridge) => (
            <Fridge
              key={fridge.id}
              name={fridge.name}
              products={products.filter((p) => p.fridgeId === fridge.id)}
              onEdit={() => setEditing(fridge)}
              onDropProduct={(id) => void move(id, fridge)}
              onOpenProduct={onOpenProduct}
            />
          ))}
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="flex min-h-28 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong font-bold text-ink-muted transition-colors hover:border-cobalt hover:text-cobalt"
          >
            <Plus className="h-5 w-5" />
            Otro refri
          </button>
        </div>
        {loose.length > 0 && (
          <div className="w-full shrink-0 lg:w-72">
            <Fridge
              name="Sin refri"
              products={loose}
              onDropProduct={(id) => void move(id, null)}
              onOpenProduct={onOpenProduct}
            />
          </div>
        )}
      </div>

      {editing && (
        <FridgeModal
          fridge={editing === 'new' ? null : editing}
          suggestedName={`Refri ${fridges.length + 1}`}
          productCount={
            editing === 'new' ? 0 : products.filter((p) => p.fridgeId === editing.id).length
          }
          onClose={() => setEditing(null)}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}
    </>
  );
}

function Fridge({
  name,
  products,
  onEdit,
  onDropProduct,
  onOpenProduct,
}: {
  name: string;
  products: ProductDto[];
  /** Missing for "Sin refri", which is not a real fridge. */
  onEdit?: (() => void) | undefined;
  onDropProduct: (productId: string) => void;
  onOpenProduct: (productId: string) => void;
}): React.JSX.Element {
  const [over, setOver] = useState(false);
  const real = onEdit !== undefined;
  return (
    <section
      aria-label={name}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onDropProduct(e.dataTransfer.getData(DRAG_TYPE));
      }}
      className={`overflow-hidden rounded-2xl border-2 bg-surface transition-colors ${
        over
          ? 'border-cobalt bg-cobalt-wash'
          : real
            ? 'border-ink'
            : 'border-dashed border-line-strong'
      }`}
    >
      {/* Freezer door, with its handle */}
      <header
        className={`flex min-h-16 items-center gap-3 px-3 py-2 ${
          real ? 'border-b-2 border-ink bg-[#d8e4f8]' : 'border-b border-line'
        }`}
      >
        {real && <span aria-hidden="true" className="h-8 w-1.5 shrink-0 rounded-full bg-ink" />}
        <h2 className="min-w-0 flex-1 truncate text-lg font-extrabold text-ink">{name}</h2>
        <span className="text-sm text-ink-muted tabular-nums">
          {products.length} {products.length === 1 ? 'producto' : 'productos'}
        </span>
        {onEdit && (
          <IconButton label={`Cambiar nombre o quitar ${name}`} className="-mr-1" onClick={onEdit}>
            <PencilLine className="h-4 w-4" />
          </IconButton>
        )}
      </header>

      <ul className={real ? 'min-h-36' : ''}>
        {products.map((p) => (
          <li key={p.id} className="border-b border-line last:border-b-0">
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_TYPE, p.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onClick={() => onOpenProduct(p.id)}
              className="group flex w-full cursor-grab items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-hielo active:cursor-grabbing"
            >
              <ProductPicture product={p} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-snug font-bold text-ink">{p.name}</span>
                <span
                  className={`block text-[13px] tabular-nums ${p.stockMilli > 0 ? 'text-ink-muted' : 'text-ink-faint'}`}
                >
                  {p.stockMilli > 0 ? formatQty(p.stockMilli, p.baseUnit) : 'Se acabó'}
                </span>
              </span>
              <GripVertical className="h-4 w-4 shrink-0 text-line-strong group-hover:text-ink-muted" />
            </button>
          </li>
        ))}
        {products.length === 0 && (
          <li className="px-4 py-10 text-center text-sm text-ink-muted">
            Vacío. Arrastra aquí un producto.
          </li>
        )}
      </ul>
    </section>
  );
}
