import React, { useState } from 'react';
import { formatMxn } from '../../../domain/format';
import { Button } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';

const PIECES = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50];

/** Counting the drawer by bills and coins, so nobody has to add it up on the side. */
export function BillCounter({
  onUse,
  onClose,
}: {
  onUse: (totalCents: number) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [counts, setCounts] = useState<Record<number, string>>({});
  const total = PIECES.reduce((sum, cents) => sum + cents * (Number(counts[cents]) || 0), 0);
  return (
    <Modal
      title="Contar billetes y monedas"
      subtitle="Escribe cuántos hay de cada uno."
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onUse(total);
        }}
      >
        <div className="grid grid-cols-2 gap-x-5 gap-y-2">
          {PIECES.map((cents, i) => (
            <label key={cents} className="flex items-center justify-between gap-2">
              <span className="numerals text-2xl font-bold text-ink">
                {cents >= 100 ? `$${(cents / 100).toLocaleString('es-MX')}` : '50¢'}
              </span>
              <input
                type="text"
                inputMode="numeric"
                autoFocus={i === 0}
                value={counts[cents] ?? ''}
                onChange={(e) =>
                  setCounts((p) => ({
                    ...p,
                    [cents]: e.target.value.replace(/\D/g, '').slice(0, 4),
                  }))
                }
                placeholder="0"
                className="field-control numerals w-24 py-1.5 text-right text-2xl font-bold"
              />
            </label>
          ))}
        </div>
        <div className="mt-5 flex items-baseline justify-between border-t border-line pt-4">
          <span className="font-bold text-ink-muted">Total</span>
          <span className="numerals text-[44px] font-extrabold text-ink">{formatMxn(total)}</span>
        </div>
        <ModalActions className="mt-3">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary">
            Usar este total
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
