import React from 'react';
import { CloudOff, CloudUpload } from 'lucide-react';
import { LineArt, type LineArtId } from '../art/LineArt';
import { TileMark } from '../ui/TileMark';
import type { MainTab } from './navigation-types';

const NAV_ITEMS: { id: MainTab; label: string; art: LineArtId }[] = [
  { id: 'sales', label: 'Vender', art: 'basket' },
  { id: 'inventory', label: 'Inventario', art: 'fridge' },
  { id: 'fiado', label: 'Fiado', art: 'notebook' },
  { id: 'orders', label: 'Pedidos', art: 'bag' },
  { id: 'cash', label: 'Caja', art: 'register' },
  { id: 'settings', label: 'Ajustes', art: 'dials' },
];

/** A rail at the left on the laptop; a bar at the bottom on a small tablet or phone. */
export function NavRail({
  active,
  onSelect,
  pendingOrders,
  cloudConfigured,
  cloudError,
  pendingUploads,
  onOpenCloud,
}: {
  active: MainTab;
  onSelect: (tab: MainTab) => void;
  pendingOrders: number;
  cloudConfigured: boolean;
  cloudError: boolean;
  pendingUploads: number;
  onOpenCloud: () => void;
}): React.JSX.Element {
  return (
    <aside className="order-last flex shrink-0 border-t border-line bg-surface md:order-first md:w-[104px] md:flex-col md:border-t-0 md:border-r">
      <div className="hidden justify-center pt-4 pb-3 text-cobalt md:flex">
        <TileMark className="h-11 w-11" />
      </div>

      <nav aria-label="Secciones" className="flex flex-1 md:flex-col md:gap-1 md:px-2.5">
        {NAV_ITEMS.map((item) => {
          const isActive = item.id === active;
          const badge = item.id === 'orders' && pendingOrders > 0 ? pendingOrders : null;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelect(item.id)}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[12px] font-bold transition-colors md:flex-none md:rounded-2xl md:py-2.5 md:text-[13px] ${
                isActive
                  ? 'bg-cobalt-wash text-cobalt'
                  : 'text-ink-muted hover:bg-hielo hover:text-ink'
              }`}
            >
              <LineArt name={item.art} filled={isActive} className="h-7 w-7 md:h-8 md:w-8" />
              {item.label}
              {badge !== null && (
                <span
                  aria-label={`${badge} por entregar`}
                  className="absolute top-1 right-[calc(50%-26px)] min-w-5 rounded-full bg-cobalt px-1 text-center text-[13px] leading-5 font-bold text-white tabular-nums"
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onOpenCloud}
        className="mx-2.5 mb-3 hidden flex-col items-center gap-0.5 rounded-xl py-2 text-[12px] leading-tight font-bold text-ink-muted hover:bg-hielo hover:text-ink md:flex"
      >
        {cloudConfigured ? (
          <CloudUpload className={`h-5 w-5 ${cloudError ? 'text-mango' : 'text-limon'}`} />
        ) : (
          <CloudOff className="h-5 w-5" />
        )}
        {!cloudConfigured
          ? 'Sin nube'
          : pendingUploads === 0
            ? 'Al día'
            : `${pendingUploads} por subir`}
      </button>
    </aside>
  );
}
