import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { CartDto } from '../../../application/types';

/** One tab per worker: the tab and the ticket below it are the same open account. */
export function WorkerTabs({
  carts,
  activeCartId,
  onSelectCart,
  onCreateWorker,
}: {
  carts: CartDto[];
  activeCartId: string;
  onSelectCart: (cartId: string) => void;
  onCreateWorker: (name: string) => Promise<void>;
}): React.JSX.Element {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreateWorker(name.trim());
    setName('');
    setAdding(false);
  };

  if (adding) {
    return (
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="flex items-center gap-1.5 px-3 pt-3 pb-2"
      >
        <input
          type="text"
          autoFocus
          aria-label="Nombre de quien atiende"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre de quien atiende"
          className="field-control min-w-0 flex-1 py-2"
        />
        <button
          type="submit"
          className="rounded-lg bg-cobalt px-3 py-2 text-sm font-bold text-white"
        >
          Agregar
        </button>
        <button
          type="button"
          onClick={() => setAdding(false)}
          className="rounded-lg px-2 py-2 text-sm font-bold text-ink-muted hover:bg-sunk"
        >
          Cancelar
        </button>
      </form>
    );
  }

  return (
    <div
      role="tablist"
      aria-label="Cuentas abiertas"
      className="scroll-strip flex items-end gap-1 px-3 pt-3"
    >
      {carts.map((cart) => {
        const active = cart.id === activeCartId;
        const count = cart.items.length;
        return (
          <button
            key={cart.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelectCart(cart.id)}
            className={`relative flex min-w-0 shrink-0 items-center gap-1.5 min-h-[46px] rounded-t-xl px-3.5 text-sm font-bold transition-colors ${
              active
                ? 'z-10 border border-b-0 border-line bg-surface text-ink'
                : 'text-ink-muted hover:bg-sunk hover:text-ink'
            }`}
          >
            {active && (
              <span className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-cobalt" />
            )}
            <span className="truncate">{cart.workerName}</span>
            {count > 0 && (
              <span
                aria-label={`${count} productos`}
                className={`numerals rounded-full px-1.5 py-0.5 text-[13px] font-extrabold ${
                  active ? 'bg-cobalt text-white' : 'bg-line text-ink'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => setAdding(true)}
        aria-label="Abrir otra cuenta para alguien más"
        title="Abrir otra cuenta"
        className="ml-0.5 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-sunk hover:text-ink"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
