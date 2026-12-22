import React, { useState } from 'react';
import type { ProductDto, WorkerDto } from '../../../application/types';
import { formatMxn, parsePesosToCents } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { ProductPicture } from '../../components/products/ProductPicture';
import { Button, PinInput } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';

interface PricesFormProps {
  products: ProductDto[];
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}

type Edits = Record<string, { retail: string; wholesale: string }>;

export function PricesForm({
  products,
  workers,
  onRefresh,
  onNotify,
}: PricesFormProps): React.JSX.Element {
  const [edits, setEdits] = useState<Edits>({});
  const [pin, setPin] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const pesos = (cents: number) => (cents / 100).toFixed(2);
  const changed = products.filter((p) => {
    const e = edits[p.id];
    return (
      e && (e.retail !== pesos(p.retailPriceCents) || e.wholesale !== pesos(p.wholesalePriceCents))
    );
  });
  const changedCount = changed.length;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const updates = changed.map((p) => ({
        productId: p.id,
        retailPriceCents: parsePesosToCents(edits[p.id]!.retail),
        wholesalePriceCents: parsePesosToCents(edits[p.id]!.wholesale),
      }));
      await posClient.bulkUpdatePrices({
        pin,
        workerId: workers[0]?.id ?? 'worker',
        updates,
      });
      setPin('');
      setEdits({});
      onNotify('Precios del día guardados');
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
      className="overflow-hidden rounded-2xl border border-line bg-surface"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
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
            {products.map((p) => {
              const current = edits[p.id] ?? {
                retail: pesos(p.retailPriceCents),
                wholesale: pesos(p.wholesalePriceCents),
              };
              const set = (key: 'retail' | 'wholesale', value: string) =>
                setEdits((prev) => ({
                  ...prev,
                  [p.id]: { ...current, [key]: value },
                }));
              return (
                <tr key={p.id}>
                  <td>
                    <span className="flex items-center gap-3">
                      <ProductPicture product={p} size="sm" />
                      <span>
                        <span className="font-bold text-ink">{p.name}</span>
                        <span className="ml-1.5 text-ink-muted">
                          por {p.baseUnit === 'kg' ? 'kg' : 'pza'}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="num text-ink-muted">
                    {p.latestCostPerUnitCents !== null
                      ? formatMxn(p.latestCostPerUnitCents)
                      : 'Sin compras'}
                  </td>
                  <td className="num">
                    <PriceInput
                      label={`Menudeo de ${p.name}`}
                      value={current.retail}
                      changed={current.retail !== pesos(p.retailPriceCents)}
                      onChange={(v) => set('retail', v)}
                    />
                  </td>
                  <td className="num">
                    <PriceInput
                      label={`Mayoreo de ${p.name}`}
                      value={current.wholesale}
                      changed={current.wholesale !== pesos(p.wholesalePriceCents)}
                      onChange={(v) => set('wholesale', v)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </form>
  );
}

function PriceInput({
  label,
  value,
  changed,
  onChange,
}: {
  label: string;
  value: string;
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
        onChange={(e) => onChange(e.target.value)}
        className={`field-control numerals w-32 py-1.5 pl-6 text-right text-xl font-bold ${
          changed ? 'border-cobalt bg-cobalt-wash text-cobalt' : ''
        }`}
      />
    </span>
  );
}
