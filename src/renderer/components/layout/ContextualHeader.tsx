import React from 'react';
import { Menu } from 'lucide-react';
import type { CashCutDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { formatWhen } from '../../format-time';
import { HardwareHeaderPill } from '../hardware/ScaleCaptureBar';
import type {
  FiadoSubTab,
  InventorySubTab,
  MainTab,
  ManagementSubTab,
  OrdersSubTab,
} from './navigation-types';
import { NAV_ITEMS } from './SidebarNav';

interface ContextualHeaderProps {
  activeTab: MainTab;
  onOpenMobileMenu: () => void;
  activeCashCut: CashCutDto | null;
  onOpenCashCut: () => void;
  inventorySubTab: InventorySubTab;
  onSelectInventorySubTab: (tab: InventorySubTab) => void;
  alertCount: number;
  fiadoSubTab: FiadoSubTab;
  onSelectFiadoSubTab: (tab: FiadoSubTab) => void;
  totalDebtCents: number;
  ordersSubTab: OrdersSubTab;
  onSelectOrdersSubTab: (tab: OrdersSubTab) => void;
  pendingOrdersCount: number;
  managementSubTab: ManagementSubTab;
  onSelectManagementSubTab: (tab: ManagementSubTab) => void;
  salesCount: number;
}

interface SubTab<T extends string> {
  id: T;
  label: string;
  count?: number | undefined;
}

export function ContextualHeader(props: ContextualHeaderProps): React.JSX.Element {
  const { activeTab, onOpenMobileMenu, activeCashCut, onOpenCashCut, totalDebtCents } = props;
  const title = NAV_ITEMS.find((n) => n.id === activeTab)?.title ?? '';

  return (
    <header className="shrink-0 border-b border-line bg-surface px-3 sm:px-6">
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menú"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-ink md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <h1 className="font-display text-[30px] leading-none font-extrabold tracking-tight text-ink">
            {title}
          </h1>

          {activeTab === 'sales' && (
            <button
              type="button"
              onClick={onOpenCashCut}
              className={`rounded-full px-3 py-1 text-[13px] font-bold transition-colors ${
                activeCashCut
                  ? 'bg-limon-wash text-limon hover:bg-limon/15'
                  : 'bg-mango-wash text-mango hover:bg-mango/15'
              }`}
            >
              {activeCashCut
                ? `Caja abierta ${formatWhen(activeCashCut.openedAt).replace(/^a las/, 'desde las').replace(/^el/, 'desde el')}`
                : 'Caja sin abrir: ábrela antes de cobrar'}
            </button>
          )}

          {activeTab === 'fiado' && (
            <span className="flex items-baseline gap-2 rounded-full bg-mango-wash px-3 py-1 text-[13px] font-bold text-mango">
              Por cobrar
              <span className="numerals text-lg font-extrabold">{formatMxn(totalDebtCents)}</span>
            </span>
          )}
        </div>

        <HardwareHeaderPill />
      </div>

      {activeTab === 'inventory' && (
        <HeaderTabs<InventorySubTab>
          value={props.inventorySubTab}
          onChange={props.onSelectInventorySubTab}
          tabs={[
            { id: 'alerts', label: 'Alertas', count: props.alertCount },
            { id: 'catalog', label: 'Catálogo y lotes' },
            { id: 'purchase', label: 'Registrar compra' },
            { id: 'adjust', label: 'Casa o merma' },
            { id: 'bulk_prices', label: 'Precios del día' },
            { id: 'new_product', label: 'Nuevo producto' },
          ]}
        />
      )}
      {activeTab === 'fiado' && (
        <HeaderTabs<FiadoSubTab>
          value={props.fiadoSubTab}
          onChange={props.onSelectFiadoSubTab}
          tabs={[
            { id: 'accounts', label: 'Cuentas y abonos' },
            { id: 'new_customer', label: 'Nuevo cliente' },
          ]}
        />
      )}
      {activeTab === 'orders' && (
        <HeaderTabs<OrdersSubTab>
          value={props.ordersSubTab}
          onChange={props.onSelectOrdersSubTab}
          tabs={[
            { id: 'list', label: 'Por entregar', count: props.pendingOrdersCount },
            { id: 'new_order', label: 'Nuevo pedido' },
          ]}
        />
      )}
      {activeTab === 'management' && (
        <HeaderTabs<ManagementSubTab>
          value={props.managementSubTab}
          onChange={props.onSelectManagementSubTab}
          tabs={[
            { id: 'cash_cut', label: 'Corte de caja' },
            { id: 'sales', label: 'Ventas', count: props.salesCount },
            { id: 'profit', label: 'Utilidad' },
            { id: 'system', label: 'Nube y respaldos' },
          ]}
        />
      )}
    </header>
  );
}

function HeaderTabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (tab: T) => void;
  tabs: SubTab<T>[];
}): React.JSX.Element {
  return (
    <nav aria-label="Secciones de esta pantalla" className="scroll-strip -mb-px flex gap-1">
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => onChange(tab.id)}
            className={`flex shrink-0 items-center gap-2 border-b-[3px] px-3 pt-1 pb-2.5 text-sm font-bold transition-colors ${
              active
                ? 'border-cobalt text-cobalt'
                : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span
                className={`numerals rounded-full px-1.5 py-0.5 text-[13px] font-extrabold ${
                  active ? 'bg-cobalt text-white' : 'bg-sunk text-ink-muted'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
