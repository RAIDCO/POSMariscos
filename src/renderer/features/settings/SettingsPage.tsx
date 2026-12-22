import React from 'react';
import type { BusinessProfileDto, DemoDataStatusDto } from '../../../application/store-types';
import type {
  AuditLogDto,
  HealthStatusDto,
  ProductDto,
  WorkerDto,
} from '../../../application/types';
import type { Notify, SettingsSubTab } from '../../components/layout/navigation-types';
import { SectionBar } from '../../components/layout/SectionBar';
import { BusinessView } from './BusinessView';
import { CloudView } from './CloudView';
import { HistoryView } from './HistoryView';
import { PeopleView } from './PeopleView';
import { PrinterCards } from './PrinterCards';
import { ScaleCard } from './ScaleCard';
import { ScannerCard } from './ScannerCard';

export function SettingsPage({
  subTab,
  onSelectSubTab,
  products,
  workers,
  business,
  demoData,
  health,
  auditLogs,
  onRegisterBarcode,
  onRefresh,
  onNotify,
}: {
  subTab: SettingsSubTab;
  onSelectSubTab: (tab: SettingsSubTab) => void;
  products: ProductDto[];
  workers: WorkerDto[];
  business: BusinessProfileDto;
  demoData: DemoDataStatusDto;
  health: HealthStatusDto;
  auditLogs: AuditLogDto[];
  onRegisterBarcode: (barcode: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const workerId = workers[0]?.id ?? '';
  return (
    <div className="flex h-full flex-col">
      <SectionBar<SettingsSubTab>
        tabs={[
          { id: 'hardware', label: 'Equipo' },
          { id: 'business', label: 'Negocio' },
          { id: 'people', label: 'Personas' },
          { id: 'cloud', label: 'Nube y respaldos' },
          { id: 'history', label: 'Bitácora' },
        ]}
        active={subTab}
        onSelect={onSelectSubTab}
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        {subTab === 'hardware' && (
          <div className="mx-auto max-w-6xl">
            <p className="mb-4 text-ink-muted">
              Aquí se conecta y se prueba cada aparato, uno por uno. Lo que funcione aquí funciona
              en el mostrador.
            </p>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <div className="space-y-4">
                <ScaleCard />
                <ScannerCard products={products} onRegisterBarcode={onRegisterBarcode} />
              </div>
              <div className="space-y-4">
                <PrinterCards
                  business={business}
                  workerId={workerId}
                  onRefresh={onRefresh}
                  onNotify={onNotify}
                />
              </div>
            </div>
          </div>
        )}
        {subTab === 'business' && (
          <BusinessView
            key={demoData.present ? 'demo' : 'real'}
            business={business}
            demoData={demoData}
            workerId={workerId}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {subTab === 'people' && (
          <PeopleView workers={workers} onRefresh={onRefresh} onNotify={onNotify} />
        )}
        {subTab === 'cloud' && (
          <CloudView
            health={health}
            workerId={workerId}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {subTab === 'history' && <HistoryView auditLogs={auditLogs} workers={workers} />}
      </div>
    </div>
  );
}
