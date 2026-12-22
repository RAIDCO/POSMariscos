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
export type SettingsSubTab = SubTabOf<'settings'>;

/** Where the user is. Each section remembers its own sub tab. */
export interface NavigationState {
  tab: MainTab;
  inventory: InventorySubTab;
  fiado: FiadoSubTab;
  orders: OrdersSubTab;
  cash: CashSubTab;
  settings: SettingsSubTab;
}

export const INITIAL_NAVIGATION: NavigationState = {
  tab: 'sales',
  inventory: 'fridges',
  fiado: 'accounts',
  orders: 'list',
  cash: 'cut',
  settings: 'hardware',
};

export function toScreenContext(nav: NavigationState): ActivePosScreenContext {
  if (nav.tab === 'sales') return { tab: 'sales' };
  return { tab: nav.tab, subTab: nav[nav.tab] } as ActivePosScreenContext;
}

export interface NotifyAction {
  label: string;
  run: () => void;
}

export type Notify = (msg: string, kind?: 'success' | 'error', action?: NotifyAction) => void;
