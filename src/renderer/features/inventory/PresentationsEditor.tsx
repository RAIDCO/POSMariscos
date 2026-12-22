import React from 'react';
import { Plus, X } from 'lucide-react';
import type { BaseUnit } from '../../../domain/format';
import { Button, FieldGroup, IconButton } from '../../components/ui/controls';
import type { DraftPresentation } from './product-draft';

export function PresentationsEditor({
  value,
  baseUnit,
  onChange,
}: {
  value: DraftPresentation[];
  baseUnit: BaseUnit;
  onChange: (next: DraftPresentation[]) => void;
}): React.JSX.Element {
  const update = (idx: number, patch: Partial<DraftPresentation>) =>
    onChange(value.map((p, i) => (i === idx ? { ...p, ...patch } : p)));

  return (
    <FieldGroup
      label="Cajas y bolsas"
      hint="Para vender o comprar un paquete completo de un toque."
    >
      <div className="space-y-2">
        {value.map((pr, idx) => (
          <div key={pr.id ?? `new-${idx}`} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              aria-label="Nombre de la presentación"
              value={pr.name}
              onChange={(e) => update(idx, { name: e.target.value })}
              placeholder="Bolsa 2 kg"
              className="field-control min-w-32 flex-1"
            />
            <span className="relative">
              <input
                type="text"
                inputMode="decimal"
                aria-label="Cantidad que trae"
                disabled={pr.isVariable}
                value={pr.isVariable ? '' : pr.qty}
                onChange={(e) => update(idx, { qty: e.target.value })}
                placeholder={pr.isVariable ? 'se pesa' : '2'}
                className="field-control w-24 pr-9 disabled:bg-sunk"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-ink-muted">
                {baseUnit === 'kg' ? 'kg' : 'pz'}
              </span>
            </span>
            {baseUnit === 'kg' && (
              <label className="flex items-center gap-1.5 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={pr.isVariable}
                  onChange={(e) => update(idx, { isVariable: e.target.checked })}
                  className="h-4 w-4 accent-cobalt"
                />
                Se pesa cada vez
              </label>
            )}
            <input
              type="text"
              data-scan-field
              aria-label="Código de barras de la presentación"
              value={pr.barcode}
              onChange={(e) => update(idx, { barcode: e.target.value })}
              placeholder="Código (opcional)"
              className="field-control w-40"
            />
            <IconButton
              label="Quitar presentación"
              tone="danger"
              onClick={() => onChange(value.filter((_, i) => i !== idx))}
            >
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        ))}
      </div>
      <Button
        size="sm"
        variant="quiet"
        className={value.length > 0 ? 'mt-2' : ''}
        onClick={() => onChange([...value, { name: '', qty: '', isVariable: false, barcode: '' }])}
      >
        <Plus className="h-4 w-4" />
        Agregar caja o bolsa
      </Button>
    </FieldGroup>
  );
}
