import React from 'react';
import type { BusinessProfileDto } from '../../../application/store-types';
import type { CartDto, CashCutDto, SaleDto, WorkerDto } from '../../../application/types';
import type { CashSubTab, Notify } from '../../components/layout/navigation-types';
import { SectionBar } from '../../components/layout/SectionBar';
import { CashCutView } from './CashCutView';
import { ProfitView } from './ProfitView';
import { SalesView } from './SalesView';

export function CashPage({
  subTab,
  onSelectSubTab,
  activeCashCut,
  cashCuts,
  sales,
  workers,
  activeCart,
  openAccounts,
  business,
  onSwitchToSales,
  onRefresh,
  onNotify,
}: {
  subTab: CashSubTab;
  onSelectSubTab: (tab: CashSubTab) => void;
  activeCashCut: CashCutDto | null;
  cashCuts: CashCutDto[];
  sales: SaleDto[];
  workers: WorkerDto[];
  activeCart: CartDto | undefined;
  openAccounts: string[];
  business: BusinessProfileDto;
  onSwitchToSales: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  return (
    <div className="flex h-full flex-col">
      <SectionBar<CashSubTab>
        tabs={[
          { id: 'cut', label: 'Corte' },
          { id: 'sales', label: 'Ventas' },
          { id: 'profit', label: 'Ganancia' },
        ]}
        active={subTab}
        onSelect={onSelectSubTab}
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        {subTab === 'cut' && (
          <CashCutView
            key={activeCashCut?.id ?? 'closed'}
            cut={activeCashCut}
            history={cashCuts.filter((c) => c.status === 'closed')}
            workers={workers}
            business={business}
            openAccounts={openAccounts}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {subTab === 'sales' && (
          <SalesView
            latestSales={sales}
            workers={workers}
            activeCart={activeCart}
            business={business}
            onSwitchToSales={onSwitchToSales}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {subTab === 'profit' && (
          <ProfitView workers={workers} onRefresh={onRefresh} onNotify={onNotify} />
        )}
      </div>
    </div>
  );
}
