import React, { useState } from 'react';
import type { OwnerDto } from '../../../application/pin-guard';
import type { DemoDataStatusDto } from '../../../application/store-types';
import type { HealthStatusDto, ProductDto, WorkerDto } from '../../../application/types';
import type { Notify } from '../../components/layout/navigation-types';
import { PageBar } from '../../components/layout/PageBar';
import { Button } from '../../components/ui/controls';
import { formatWhen } from '../../format-time';
import { DeviceList } from './DeviceList';
import { ChangePin, StartFromZero } from './OpeningTasks';
import { PeopleView } from './PeopleView';
import { SetupPage } from './SetupPage';

/**
 * Is everything connected, who sells, and the passcode. Whatever is decided once, on the day the
 * program is installed, waits apart in SetupPage.
 */
export function SettingsPage({
  products,
  workers,
  owner,
  demoData,
  health,
  onRegisterBarcode,
  onRefresh,
  onNotify,
}: {
  products: ProductDto[];
  workers: WorkerDto[];
  owner: OwnerDto;
  demoData: DemoDataStatusDto;
  health: HealthStatusDto;
  onRegisterBarcode: (barcode: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [installing, setInstalling] = useState(false);
  const shared = { workerId: workers[0]?.id ?? '', onRefresh, onNotify };
  const devices = { products, onRegisterBarcode, ...shared };

  if (installing) {
    return <SetupPage health={health} onClose={() => setInstalling(false)} {...devices} />;
  }

  return (
    <div className="flex h-full flex-col">
      <PageBar title="Ajustes">
        <Button onClick={() => setInstalling(true)}>Instalación</Button>
      </PageBar>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
            <div className="space-y-4">
              <DeviceList {...devices} />
              {demoData.present && <StartFromZero demoData={demoData} {...shared} />}
            </div>
            <div className="space-y-4">
              <PeopleView workers={workers} onRefresh={onRefresh} onNotify={onNotify} />
              <ChangePin factoryPin={owner.factoryPin} onRefresh={onRefresh} onNotify={onNotify} />
            </div>
          </div>
          <SafeCopies health={health} />
        </div>
      </div>
    </div>
  );
}

function SafeCopies({ health }: { health: HealthStatusDto }): React.JSX.Element {
  const cloud = health.cloudSync;
  return (
    <p className="mt-5 px-1 text-sm text-ink-muted">
      Todo se guarda solo y cada día se hace una copia.
      {health.lastBackupAt && ` La última, ${formatWhen(health.lastBackupAt)}.`}
      {cloud?.configured && !cloud.lastSyncError && ' También hay una copia en internet.'}
      {cloud?.configured && cloud.lastSyncError && (
        <span className="block font-bold text-mango">
          La copia en internet no está subiendo. Se puede seguir vendiendo; el motivo está en
          Instalación.
        </span>
      )}
    </p>
  );
}
