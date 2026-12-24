import type { ActivePosScreenContext } from '../../../domain/hardware';

export type MainTab = ActivePosScreenContext['tab'];
type SubTabOf<T extends MainTab> = Extract<
  ActivePosScreenContext,
  { tab: T; subTab: string }
>['subTab'];

export type InventorySubTab = SubTabOf<'inventory'>;
export type FiadoSubTab = SubTabOf<'fiado'>;
export type OrdersSubTab = SubTabOf<'orders'>;
export type CashSubTab = SubTabOf<'cash'>;

/** Where the user is. Each section with several views remembers the last one. */
export interface NavigationState {
  tab: MainTab;
  inventory: InventorySubTab;
  fiado: FiadoSubTab;
  orders: OrdersSubTab;
  cash: CashSubTab;
}

export const INITIAL_NAVIGATION: NavigationState = {
  tab: 'sales',
  inventory: 'fridges',
  fiado: 'accounts',
  orders: 'list',
  cash: 'cut',
};

export function toScreenContext(nav: NavigationState): ActivePosScreenContext {
  if (nav.tab === 'sales' || nav.tab === 'settings') return { tab: nav.tab };
  return { tab: nav.tab, subTab: nav[nav.tab] } as ActivePosScreenContext;
}

export interface NotifyAction {
  label: string;
  run: () => void;
}

export type Notify = (msg: string, kind?: 'success' | 'error', action?: NotifyAction) => void;
