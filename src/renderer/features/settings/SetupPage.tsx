import React from 'react';
import type { HealthStatusDto, ProductDto } from '../../../application/types';
import type { Notify } from '../../components/layout/navigation-types';
import { PageBar } from '../../components/layout/PageBar';
import { Button } from '../../components/ui/controls';
import { CloudView } from './CloudView';
import { PrinterCards } from './PrinterCards';
import { ScaleCard } from './ScaleCard';
import { ScannerCard } from './ScannerCard';

/** What is decided once, on the day the program is installed: the machines and the internet. */
export function SetupPage({
  products,
  health,
  onRegisterBarcode,
  onClose,
  ...shared
}: {
  products: ProductDto[];
  health: HealthStatusDto;
  workerId: string;
  onRegisterBarcode: (barcode: string) => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  return (
    <div className="flex h-full flex-col">
      <PageBar title="Instalación">
        <Button onClick={onClose}>Volver a Ajustes</Button>
      </PageBar>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
        <div className="mx-auto grid max-w-6xl items-start gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <ScaleCard />
            <ScannerCard products={products} onRegisterBarcode={onRegisterBarcode} />
          </div>
          <div className="space-y-4">
            <PrinterCards {...shared} />
            <CloudView health={health} {...shared} />
          </div>
        </div>
      </div>
    </div>
  );
}
