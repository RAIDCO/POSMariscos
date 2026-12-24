import React, { useState } from 'react';
import { PencilLine, Plus } from 'lucide-react';
import type { FridgeDto } from '../../../application/store-types';
import type { CategoryDto, ProductDto } from '../../../application/types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { searchProducts } from '../../components/products/product-search';
import { ProductPicture } from '../../components/products/ProductPicture';
import { stockText } from '../../components/products/readiness';
import { Button, IconButton } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { FridgeModal } from './FridgeModal';

const DRAG_TYPE = 'application/x-mariscos-product';
/** From here on a list has its own search and scrolls by itself, so the fridges stay in sight. */
const LONG_LIST = 12;

/** The shop's fridges as they stand in the back: what is in each one, and drag to move it. */
export function FridgeBoard({
  fridges,
  products,
  categories,
  onOpenProduct,
  onRefresh,
  onNotify,
}: {
  fridges: FridgeDto[];
  products: ProductDto[];
  categories: CategoryDto[];
  onOpenProduct: (productId: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [editing, setEditing] = useState<FridgeDto | 'new' | null>(null);
  /** Chosen with "Mover"; the next fridge that is tapped takes it. */
  const [movingId, setMovingId] = useState<string | null>(null);
  const moving = products.find((p) => p.id === movingId) ?? null;
  // Shelf by shelf, with the seafood first: spices never go in a fridge anyway.
  const shelf = new Map(categories.map((c, i) => [c.id, i]));
  const shelfOf = (p: ProductDto) => shelf.get(p.categoryId ?? '') ?? categories.length;
  const loose = products.filter((p) => !p.fridgeId).sort((a, b) => shelfOf(a) - shelfOf(b));

  const move = async (productId: string, fridge: FridgeDto | null) => {
    setMovingId(null);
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
      {moving ? (
        <div className="mb-4 flex min-h-[52px] flex-wrap items-center justify-between gap-2 rounded-xl bg-pino-wash px-4 py-1 font-bold text-pino">
          ¿A qué refri va {moving.name}?
          <Button size="sm" onClick={() => setMovingId(null)}>
            Dejarlo donde está
          </Button>
        </div>
      ) : (
        <p className="mb-4 flex min-h-[52px] items-center text-sm text-ink-muted">
          Toca un producto para ver sus datos. Para cambiarlo de refri, toca Mover o arrástralo.
        </p>
      )}
      <div className="flex flex-col items-start gap-4 lg:flex-row">
        <div className="grid w-full flex-1 grid-cols-[repeat(auto-fill,minmax(250px,1fr))] items-start gap-4">
          {fridges.map((fridge) => (
            <Fridge
              key={fridge.id}
              name={fridge.name}
              products={products.filter((p) => p.fridgeId === fridge.id)}
              moving={moving}
              onMove={setMovingId}
              onEdit={() => setEditing(fridge)}
              onDropProduct={(id) => void move(id, fridge)}
              onOpenProduct={onOpenProduct}
            />
          ))}
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="flex min-h-28 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong font-bold text-ink-muted transition-colors hover:border-pino hover:text-pino"
          >
            <Plus className="h-5 w-5" />
            Otro refri
          </button>
        </div>
        {(loose.length > 0 || moving) && (
          <div className="w-full shrink-0 lg:w-72">
            <Fridge
              name="Sin refri"
              products={loose}
              moving={moving}
              onMove={setMovingId}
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
  moving,
  onMove,
  onEdit,
  onDropProduct,
  onOpenProduct,
}: {
  name: string;
  products: ProductDto[];
  moving: ProductDto | null;
  onMove: (productId: string) => void;
  /** Missing for "Sin refri", which is not a real fridge. */
  onEdit?: (() => void) | undefined;
  onDropProduct: (productId: string) => void;
  onOpenProduct: (productId: string) => void;
}): React.JSX.Element {
  const [over, setOver] = useState(false);
  const [query, setQuery] = useState('');
  const long = products.length > LONG_LIST;
  const shown = long ? searchProducts(products, query) : products;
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
        over ? 'border-pino bg-pino-wash' : real ? 'border-ink' : 'border-dashed border-line-strong'
      }`}
    >
      {/* Freezer door, with its handle */}
      <header
        className={`flex min-h-16 items-center gap-3 px-3 py-2 ${
          real ? 'border-b-2 border-ink bg-azul-wash' : 'border-b border-line'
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

      {moving && !products.includes(moving) && (
        <div className="p-2">
          <Button variant="primary" className="w-full" onClick={() => onDropProduct(moving.id)}>
            {real ? 'Poner aquí' : 'Dejar sin refri'}
          </Button>
        </div>
      )}
      {long && (
        <div className="border-b border-line p-2">
          <input
            type="search"
            aria-label={`Buscar en ${name}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar: pulpo, congelados…"
            className="field-control"
          />
        </div>
      )}
      <ul
        className={`${real ? 'min-h-36' : ''} ${long ? 'max-h-[max(320px,calc(100vh-320px))] overflow-y-auto' : ''}`}
      >
        {shown.map((p) => (
          <li
            key={p.id}
            className={`flex items-center border-b border-line last:border-b-0 ${p === moving ? 'bg-pino-wash' : ''}`}
          >
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_TYPE, p.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onClick={() => onOpenProduct(p.id)}
              className="flex min-w-0 flex-1 cursor-grab items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-hielo active:cursor-grabbing"
            >
              <ProductPicture product={p} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-snug font-bold text-ink">{p.name}</span>
                <span
                  className={`block text-[13px] tabular-nums ${p.stockMilli > 0 ? 'text-ink-muted' : 'text-ink-faint'}`}
                >
                  {stockText(p)}
                </span>
              </span>
            </button>
            {!moving && (
              <Button
                size="sm"
                variant="ghost"
                className="mr-1.5 min-h-[44px]"
                aria-label={`Mover ${p.name}`}
                onClick={() => onMove(p.id)}
              >
                Mover
              </Button>
            )}
          </li>
        ))}
        {shown.length === 0 && (
          <li className="px-4 py-10 text-center text-sm text-ink-muted">
            {long ? 'No hay productos así.' : 'Vacío'}
          </li>
        )}
      </ul>
    </section>
  );
}
