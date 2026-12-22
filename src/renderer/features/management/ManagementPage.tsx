import React from 'react';
import type {
  AuditLogDto,
  CartDto,
  CashCutDto,
  HealthStatusDto,
  SaleDto,
  WorkerDto,
} from '../../../application/types';
import type { ManagementSubTab } from '../../components/layout/navigation-types';
import { CashCutSection } from './CashCutSection';
import { ProfitReportSection, SystemAndAuditSection } from './ProfitAndSystemSection';
import { SalesHistorySection } from './SalesHistorySection';

interface ManagementPageProps {
  subTab: ManagementSubTab;
  sales: SaleDto[];
  activeCashCut: CashCutDto | null;
  cashCuts: CashCutDto[];
  workers: WorkerDto[];
  activeCart: CartDto | undefined;
  health: HealthStatusDto;
  auditLogs: AuditLogDto[];
  onSwitchToSales: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

export function ManagementPage({
  subTab,
  sales,
  activeCashCut,
  cashCuts,
  workers,
  activeCart,
  health,
  auditLogs,
  onSwitchToSales,
  onRefresh,
  onNotify,
}: ManagementPageProps): React.JSX.Element {
  return (
    <div className="h-full overflow-y-auto px-3 py-5 sm:px-6">
      {subTab === 'cash_cut' && (
        <CashCutSection
          activeCashCut={activeCashCut}
          cashCuts={cashCuts}
          workers={workers}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      {subTab === 'sales' && (
        <SalesHistorySection
          sales={sales}
          workers={workers}
          activeCart={activeCart}
          onSwitchToSales={onSwitchToSales}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      {subTab === 'profit' && (
        <ProfitReportSection workers={workers} onRefresh={onRefresh} onNotify={onNotify} />
      )}

      {subTab === 'system' && (
        <SystemAndAuditSection
          health={health}
          auditLogs={auditLogs}
          workers={workers}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
