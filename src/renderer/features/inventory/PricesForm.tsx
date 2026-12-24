import React, { memo, useCallback, useState } from 'react';
import type { CategoryDto, ProductDto, WorkerDto } from '../../../application/types';
import { formatMxn, parsePesosToCents } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { searchProducts } from '../../components/products/product-search';
import { ProductPicture } from '../../components/products/ProductPicture';
import { needsPrice } from '../../components/products/readiness';
import { Button, PinInput, SegmentedControl } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

interface PricesFormProps {
  products: ProductDto[];
  categories: CategoryDto[];
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}

interface Edit {
  retail: string;
  wholesale: string;
}
type SetPrice = (product: ProductDto, key: keyof Edit, value: string) => void;

/** A product without a price shows an empty box instead of 0.00. */
const pesos = (cents: number) => (cents === 0 ? '' : (cents / 100).toFixed(2));
const saved = (p: ProductDto): Edit => ({
  retail: pesos(p.retailPriceCents),
  wholesale: pesos(p.wholesalePriceCents),
});
const cents = (text: string) => parsePesosToCents(text.replace(/[$,\s]/g, ''));

export function PricesForm({
  products,
  categories,
  workers,
  onRefresh,
  onNotify,
}: PricesFormProps): React.JSX.Element {
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [pin, setPin] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const unpriced = products.filter(needsPrice);
  const [view, setView] = useState<'all' | 'unpriced'>('all');

  const changed = products.filter((p) => {
    const e = edits[p.id];
    const s = saved(p);
    return e && e.retail.trim() !== '' && (e.retail !== s.retail || e.wholesale !== s.wholesale);
  });
  const changedCount = changed.length;
  const shown = searchProducts(view === 'unpriced' ? unpriced : products, query).filter(
    (p) => !categoryId || p.categoryId === categoryId,
  );

  const setPrice = useCallback<SetPrice>((product, key, value) => {
    setEdits((prev) => ({
      ...prev,
      [product.id]: { ...(prev[product.id] ?? saved(product)), [key]: value },
    }));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const updates = changed.map((p) => {
        const { retail, wholesale } = edits[p.id]!;
        const retailPriceCents = cents(retail);
        return {
          productId: p.id,
          retailPriceCents,
          wholesalePriceCents: wholesale.trim() ? cents(wholesale) : retailPriceCents,
        };
      });
      await posClient.bulkUpdatePrices({ pin, workerId: workers[0]?.id ?? 'worker', updates });
      setPin('');
      setEdits({});
      onNotify('Precios guardados');
      await onRefresh();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="rounded-2xl border border-line bg-surface"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-4">
        <div>
          <h2 className="text-xl font-extrabold text-ink">Precios del día</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            Cambia los que subieron o bajaron y guarda todo junto con el PIN del encargado.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PinInput
            value={pin}
            onChange={setPin}
            aria-label="PIN del encargado"
            placeholder="PIN"
            className="w-28"
          />
          <Button
            type="submit"
            variant="primary"
            disabled={saving || pin.trim() === '' || changedCount === 0}
          >
            {saving
              ? 'Guardando…'
              : changedCount === 0
                ? 'Sin cambios'
                : `Guardar ${changedCount} ${changedCount === 1 ? 'cambio' : 'cambios'}`}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-4">
        <input
          type="search"
          aria-label="Buscar producto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          placeholder="Buscar por nombre"
          className="field-control max-w-64"
        />
        <select
          aria-label="Categoría"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="field-control max-w-56"
        >
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {unpriced.length > 0 && (
          <SegmentedControl<'all' | 'unpriced'>
            label="Qué productos ver"
            value={view}
            onChange={setView}
            className="ml-auto"
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'unpriced', label: `Sin precio (${unpriced.length})` },
            ]}
          />
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Producto</th>
              <th className="num">Último costo</th>
              <th className="num">Menudeo</th>
              <th className="num">Mayoreo</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <PriceRow key={p.id} product={p} edit={edits[p.id]} onEdit={setPrice} />
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-ink-muted">
            {view === 'unpriced' && unpriced.length === 0
              ? 'Todos los productos ya tienen precio.'
              : 'No hay productos así.'}
          </p>
        )}
      </div>
    </form>
  );
}

/** Only the row being typed in is drawn again, however long the list is. */
const PriceRow = memo(function PriceRow({
  product: p,
  edit,
  onEdit,
}: {
  product: ProductDto;
  edit: Edit | undefined;
  onEdit: SetPrice;
}): React.JSX.Element {
  const before = saved(p);
  const current = edit ?? before;
  return (
    <tr>
      <td>
        <span className="flex items-center gap-3">
          <ProductPicture product={p} size="sm" />
          <span>
            <span className="font-bold text-ink">{p.name}</span>
            <span className="ml-1.5 text-ink-muted">por {p.baseUnit === 'kg' ? 'kg' : 'pza'}</span>
          </span>
        </span>
      </td>
      <td className="num text-ink-muted">
        {p.latestCostPerUnitCents ? formatMxn(p.latestCostPerUnitCents) : 'Sin compras'}
      </td>
      <td className="num">
        <PriceInput
          label={`Menudeo de ${p.name}`}
          value={current.retail}
          changed={current.retail !== before.retail}
          onChange={(v) => onEdit(p, 'retail', v)}
        />
      </td>
      <td className="num">
        <PriceInput
          label={`Mayoreo de ${p.name}`}
          value={current.wholesale}
          placeholder={current.retail}
          changed={current.wholesale !== before.wholesale}
          onChange={(v) => onEdit(p, 'wholesale', v)}
        />
      </td>
    </tr>
  );
});

function PriceInput({
  label,
  value,
  placeholder,
  changed,
  onChange,
}: {
  label: string;
  value: string;
  /** What is used when it stays empty. */
  placeholder?: string | undefined;
  changed: boolean;
  onChange: (v: string) => void;
}): React.JSX.Element {
  return (
    <span className="relative inline-block">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint">
        $
      </span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`field-control numerals w-32 py-1.5 pl-6 text-right text-xl font-bold ${
          changed ? 'border-pino bg-pino-wash text-pino' : ''
        }`}
      />
    </span>
  );
}
