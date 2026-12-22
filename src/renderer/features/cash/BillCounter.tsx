import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { formatMxn } from '../../../domain/format';
import { Button, IconButton } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';

const PIECES = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50];

function pieceName(cents: number): string {
  return cents >= 100 ? `$${(cents / 100).toLocaleString('es-MX')}` : '50¢';
}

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
  const setCount = (cents: number, count: string) =>
    setCounts((p) => ({ ...p, [cents]: count.replace(/\D/g, '').slice(0, 4) }));
  const step = (cents: number, by: number) =>
    setCounts((p) => ({
      ...p,
      [cents]: String(Math.min(9999, Math.max(0, (Number(p[cents]) || 0) + by))),
    }));
  return (
    <Modal
      title="Contar billetes y monedas"
      subtitle="Pon cuántos hay de cada uno."
      onClose={onClose}
      maxWidthClass="max-w-[640px]"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onUse(total);
        }}
      >
        <div className="grid gap-x-8 gap-y-2 sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-6">
          {PIECES.map((cents, i) => (
            <div key={cents} className="flex items-center gap-1.5">
              <span className="numerals flex-1 text-2xl font-bold text-ink">
                {pieceName(cents)}
              </span>
              <IconButton
                label={`Uno menos de ${pieceName(cents)}`}
                className="bg-sunk"
                disabled={!Number(counts[cents])}
                onClick={() => step(cents, -1)}
              >
                <Minus className="h-4 w-4" />
              </IconButton>
              <input
                type="text"
                inputMode="numeric"
                aria-label={`Cuántos de ${pieceName(cents)}`}
                autoFocus={i === 0}
                value={counts[cents] ?? ''}
                onChange={(e) => setCount(cents, e.target.value)}
                placeholder="0"
                className="field-control numerals w-16 px-1 py-1.5 text-center text-2xl font-bold"
              />
              <IconButton
                label={`Uno más de ${pieceName(cents)}`}
                className="bg-sunk"
                onClick={() => step(cents, 1)}
              >
                <Plus className="h-4 w-4" />
              </IconButton>
            </div>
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
