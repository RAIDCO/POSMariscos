import React from 'react';
import {
  BookOpen,
  CalendarClock,
  CloudOff,
  CloudUpload,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  ShoppingBasket,
  Wallet,
  X,
} from 'lucide-react';
import { useHardware } from '../hardware/HardwareContext';
import { TileMark } from '../ui/TileMark';
import type { MainTab } from './navigation-types';

interface SidebarNavProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  alertCount: number;
  pendingOrdersCount: number;
  pendingOutboxCount: number;
  cloudConfigured: boolean;
}

export const NAV_ITEMS: {
  id: MainTab;
  label: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'sales', label: 'Vender', title: 'Mostrador', subtitle: 'Cajas y báscula', icon: ShoppingBasket },
  { id: 'inventory', label: 'Inventario', title: 'Refris e inventario', subtitle: 'Compras y lotes', icon: Package },
  { id: 'fiado', label: 'Fiado', title: 'Fiado y clientes', subtitle: 'Abonos y mayoreo', icon: BookOpen },
  { id: 'orders', label: 'Pedidos', title: 'Pedidos y apartados', subtitle: 'Por entregar', icon: CalendarClock },
  { id: 'management', label: 'Caja', title: 'Caja y control', subtitle: 'Corte y respaldos', icon: Wallet },
];

export function SidebarNav({
  activeTab,
  onSelectTab,
  isExpanded,
  onToggleExpanded,
  mobileOpen,
  onCloseMobile,
  alertCount,
  pendingOrdersCount,
  pendingOutboxCount,
  cloudConfigured,
}: SidebarNavProps): React.JSX.Element {
  const { scaleActive, netWeightKg, scaleConnectedMode, openHardwareModal } = useHardware();
  const showWide = isExpanded || mobileOpen;

  const handleSelect = (tab: MainTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const badgeFor = (id: MainTab): { value: number; tone: string; label: string } | null => {
    if (id === 'inventory' && alertCount > 0) {
      return { value: alertCount, tone: 'bg-mango text-white', label: 'alertas de refri' };
    }
    if (id === 'orders' && pendingOrdersCount > 0) {
      return { value: pendingOrdersCount, tone: 'bg-cobalt text-white', label: 'pedidos pendientes' };
    }
    return null;
  };

  return (
    <>
      {mobileOpen && (
        <div onClick={onCloseMobile} className="fixed inset-0 z-40 bg-ink/40 md:hidden" />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex shrink-0 flex-col items-stretch border-r border-line bg-surface py-4 transition-all duration-200 md:static md:translate-x-0 ${
          mobileOpen ? 'w-[240px] translate-x-0' : '-translate-x-full'
        } ${isExpanded ? 'md:w-[232px]' : 'md:w-[92px]'}`}
      >
        {/* BRAND + EXPAND/COLLAPSE */}
        <div
          className={`mb-4 flex items-center px-3 ${
            showWide ? 'justify-between gap-2' : 'flex-col gap-2'
          }`}
        >
          <div className="flex items-center gap-2.5 text-cobalt" title="Mariscos POS, Aguascalientes">
            <TileMark className="h-10 w-10 shrink-0" />
            {showWide && (
              <div className="min-w-0">
                <div className="truncate text-base leading-tight font-extrabold text-ink">
                  Mariscos POS
                </div>
                <div className="truncate text-xs text-ink-muted">Aguascalientes</div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleExpanded}
            aria-label={isExpanded ? 'Contraer barra lateral' : 'Expandir barra lateral'}
            title={isExpanded ? 'Contraer barra lateral' : 'Expandir barra lateral'}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-hielo hover:text-ink md:flex"
          >
            {isExpanded ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Cerrar menú"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-hielo md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Secciones" className="flex flex-1 flex-col gap-1 px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const badge = badgeFor(item.id);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                title={`${item.title} — ${item.subtitle}`}
                onClick={() => handleSelect(item.id)}
                className={`relative flex rounded-xl font-bold transition-colors ${
                  showWide
                    ? 'items-center justify-between gap-3 px-3 py-2.5 text-left'
                    : 'flex-col items-center gap-1 py-2.5 text-[13px]'
                } ${
                  isActive
                    ? 'bg-cobalt-wash text-cobalt'
                    : 'text-ink-muted hover:bg-hielo hover:text-ink'
                }`}
              >
                {isActive && (
                  <span className="absolute top-2.5 bottom-2.5 -left-2 w-1 rounded-r-full bg-cobalt" />
                )}
                <div className={`flex items-center ${showWide ? 'min-w-0 gap-3' : 'flex-col gap-1'}`}>
                  <Icon className="h-[22px] w-[22px] shrink-0" />
                  {showWide ? (
                    <div className="min-w-0">
                      <div className="truncate text-sm leading-tight font-extrabold">
                        {item.label}
                      </div>
                      <div className="truncate text-xs font-normal text-ink-muted">
                        {item.subtitle}
                      </div>
                    </div>
                  ) : (
                    item.label
                  )}
                </div>
                {badge && (
                  <span
                    aria-label={`${badge.value} ${badge.label}`}
                    className={`numerals min-w-5 rounded-full px-1.5 py-0.5 text-center text-[13px] font-extrabold ${badge.tone} ${
                      showWide ? 'shrink-0' : 'absolute top-1 right-2.5'
                    }`}
                  >
                    {badge.value}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col gap-1.5 border-t border-line px-2 pt-3">
          <button
            type="button"
            onClick={openHardwareModal}
            title="Báscula Torrey PCR, lector e impresora"
            className={`flex w-full items-center rounded-xl transition-colors hover:bg-hielo hover:text-ink ${
              showWide ? 'justify-between px-3 py-2 text-left' : 'flex-col gap-0.5 py-2'
            } text-ink-muted`}
          >
            <div className={`flex items-center ${showWide ? 'gap-2.5' : 'flex-col gap-0.5'}`}>
              <Scale
                className={`h-5 w-5 shrink-0 ${
                  scaleConnectedMode === 'serial'
                    ? 'text-limon'
                    : scaleActive
                      ? 'text-cobalt'
                      : ''
                }`}
              />
              {showWide && (
                <div>
                  <div className="text-xs font-extrabold text-ink">Torrey PCR</div>
                  <div className="text-[11px] text-ink-muted">
                    {scaleConnectedMode === 'serial' ? 'Conectada' : 'Simulada'}
                  </div>
                </div>
              )}
            </div>
            <div className={showWide ? 'text-right' : 'text-center'}>
              <span className="numerals text-[17px] font-bold text-ink">
                {netWeightKg.toFixed(3)}
              </span>
              <span className="ml-0.5 text-[11px] font-bold">kg</span>
            </div>
          </button>

          <div
            className={`flex items-center text-[11px] font-bold text-ink-muted ${
              showWide ? 'justify-between px-3 py-1' : 'flex-col gap-0.5 py-1'
            }`}
            title={
              cloudConfigured
                ? `${pendingOutboxCount} movimientos por subir a la nube`
                : 'Nube sin configurar: todo se guarda en esta computadora'
            }
          >
            <span className="flex items-center gap-1.5">
              {cloudConfigured ? <CloudUpload className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
              {showWide && (cloudConfigured ? 'Supabase' : 'Local SQLite')}
            </span>
            <span>
              {cloudConfigured
                ? pendingOutboxCount === 0
                  ? 'Al día'
                  : `${pendingOutboxCount} pend.`
                : 'Sin nube'}
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
