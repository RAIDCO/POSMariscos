import React, { useState } from 'react';
import type { DemoDataStatusDto } from '../../../application/store-types';
import type {
  AuditLogDto,
  HealthStatusDto,
  ProductDto,
  WorkerDto,
} from '../../../application/types';
import type { Notify } from '../../components/layout/navigation-types';
import { SectionBar } from '../../components/layout/SectionBar';
import { Button } from '../../components/ui/controls';
import { CloudView } from './CloudView';
import { HistoryView } from './HistoryView';
import { ChangePin, StartFromZero } from './OpeningTasks';
import { PrinterCards } from './PrinterCards';
import { ScaleCard } from './ScaleCard';
import { ScannerCard } from './ScannerCard';

type SetupTab = 'devices' | 'opening' | 'cloud' | 'history';

/** Everything that is decided once, on the day the program is installed. */
export function SetupPage({
  pin,
  onPinChanged,
  products,
  workers,
  demoData,
  health,
  auditLogs,
  onRegisterBarcode,
  onClose,
  onRefresh,
  onNotify,
}: {
  pin: string;
  onPinChanged: (pin: string) => void;
  products: ProductDto[];
  workers: WorkerDto[];
  demoData: DemoDataStatusDto;
  health: HealthStatusDto;
  auditLogs: AuditLogDto[];
  onRegisterBarcode: (barcode: string) => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [tab, setTab] = useState<SetupTab>('devices');
  const shared = { pin, workerId: workers[0]?.id ?? '', onRefresh, onNotify };
  return (
    <div className="flex h-full flex-col">
      <SectionBar<SetupTab>
        tabs={[
          { id: 'devices', label: 'Aparatos' },
          { id: 'opening', label: 'Antes de abrir' },
          { id: 'cloud', label: 'Internet' },
          { id: 'history', label: 'Bitácora' },
        ]}
        active={tab}
        onSelect={setTab}
      >
        <Button onClick={onClose}>Salir de instalación</Button>
      </SectionBar>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        {tab === 'devices' && (
          <div className="mx-auto grid max-w-6xl items-start gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <ScaleCard />
              <ScannerCard products={products} onRegisterBarcode={onRegisterBarcode} />
            </div>
            <div className="space-y-4">
              <PrinterCards {...shared} />
            </div>
          </div>
        )}
        {tab === 'opening' && (
          <div className="mx-auto max-w-3xl space-y-4">
            <ChangePin pin={pin} onPinChanged={onPinChanged} onNotify={onNotify} />
            {demoData.present && <StartFromZero demoData={demoData} {...shared} />}
          </div>
        )}
        {tab === 'cloud' && <CloudView health={health} {...shared} />}
        {tab === 'history' && <HistoryView auditLogs={auditLogs} workers={workers} />}
      </div>
    </div>
  );
}
