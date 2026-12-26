import React from 'react';
import type { Screen } from '../../../domain/hardware';
import { LineArt, type LineArtId } from '../art/LineArt';
import { Logo } from '../ui/Logo';

interface NavItem {
  id: Screen;
  label: string;
  art: LineArtId;
}

const SELL: NavItem = { id: 'sales', label: 'Vender', art: 'basket' };
const OWNER_ITEMS: NavItem[] = [
  { id: 'products', label: 'Productos', art: 'box' },
  { id: 'history', label: 'Ventas', art: 'receipt' },
  { id: 'cash', label: 'Caja', art: 'register' },
  { id: 'fiado', label: 'Fiado', art: 'notebook' },
  { id: 'settings', label: 'Ajustes', art: 'dials' },
];

/**
 * A rail at the left on the laptop; a bar at the bottom on a small tablet or phone. Selling is all
 * there is until the owner comes in; then their sections appear, with the way out at the end.
 */
export function NavRail({
  active,
  ownerInside,
  settingsAlert,
  onSelect,
  onEnter,
  onLeave,
}: {
  active: Screen;
  ownerInside: boolean;
  /** Something in Ajustes needs a look. */
  settingsAlert: boolean;
  onSelect: (screen: Screen) => void;
  onEnter: () => void;
  onLeave: () => void;
}): React.JSX.Element {
  return (
    <aside className="order-last flex shrink-0 bg-fondo md:order-first md:w-[104px] md:flex-col">
      <div className="hidden justify-center pt-4 pb-3 md:flex">
        <Logo className="h-13 w-13" />
      </div>

      <nav
        aria-label="Secciones"
        className="flex min-w-0 flex-1 md:flex-col md:gap-1 md:px-2.5 md:pb-3"
      >
        {[SELL, ...(ownerInside ? OWNER_ITEMS : [])].map((item) => (
          <RailButton
            key={item.id}
            art={item.art}
            active={item.id === active}
            alert={item.id === 'settings' && settingsAlert}
            onClick={() => onSelect(item.id)}
          >
            {item.label}
          </RailButton>
        ))}
        <RailButton
          art={ownerInside ? 'door' : 'lock'}
          className="md:mt-auto"
          title={ownerInside ? 'Esconder las secciones del jefe' : 'Entrar con la clave'}
          onClick={ownerInside ? onLeave : onEnter}
        >
          {ownerInside ? 'Salir' : 'Jefe'}
        </RailButton>
      </nav>
    </aside>
  );
}

function RailButton({
  art,
  active = false,
  alert = false,
  className = '',
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  art: LineArtId;
  active?: boolean | undefined;
  alert?: boolean | undefined;
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-bold transition-colors sm:text-[12px] md:flex-none md:rounded-2xl md:py-2.5 md:text-[13px] ${
        active ? 'bg-fondo-active text-white' : 'text-fondo-text hover:bg-white/8 hover:text-white'
      } ${className}`}
      {...rest}
    >
      <span className="relative">
        <LineArt name={art} filled={active} className="h-7 w-7 md:h-8 md:w-8" />
        {alert && (
          <span
            role="img"
            aria-label="Hay algo que revisar"
            className="absolute -top-0.5 -right-1 h-3 w-3 rounded-full border-2 border-fondo bg-[#f5ca5c]"
          />
        )}
      </span>
      {children}
    </button>
  );
}
