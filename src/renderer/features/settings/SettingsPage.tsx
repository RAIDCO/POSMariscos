import React, { useState } from 'react';
import type { DemoDataStatusDto } from '../../../application/store-types';
import type {
  AuditLogDto,
  HealthStatusDto,
  ProductDto,
  WorkerDto,
} from '../../../application/types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, PinInput } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { formatWhen } from '../../format-time';
import { DeviceList } from './DeviceList';
import { PeopleView } from './PeopleView';
import { SetupPage } from './SetupPage';

/**
 * What somebody at the counter may need: is everything connected, and who is working. Whatever is
 * decided once, when the program is installed, waits behind the PIN in SetupPage.
 */
export function SettingsPage({
  products,
  workers,
  demoData,
  health,
  auditLogs,
  onRegisterBarcode,
  onRefresh,
  onNotify,
}: {
  products: ProductDto[];
  workers: WorkerDto[];
  demoData: DemoDataStatusDto;
  health: HealthStatusDto;
  auditLogs: AuditLogDto[];
  onRegisterBarcode: (barcode: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [askingPin, setAskingPin] = useState(false);
  /** The PIN that opened the installation page, so it is not asked again on every step. */
  const [setupPin, setSetupPin] = useState<string | null>(null);

  if (setupPin !== null) {
    return (
      <SetupPage
        pin={setupPin}
        onPinChanged={setSetupPin}
        products={products}
        workers={workers}
        demoData={demoData}
        health={health}
        auditLogs={auditLogs}
        onRegisterBarcode={onRegisterBarcode}
        onClose={() => setSetupPin(null)}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="h-full overflow-y-auto px-3 py-5 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <DeviceList
            products={products}
            workerId={workers[0]?.id ?? ''}
            onRegisterBarcode={onRegisterBarcode}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
          <PeopleView workers={workers} onRefresh={onRefresh} onNotify={onNotify} />
        </div>
        <footer className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-1">
          <SafeCopies health={health} />
          <Button variant="ghost" onClick={() => setAskingPin(true)}>
            Instalación
          </Button>
        </footer>
      </div>
      {askingPin && (
        <SetupDoor
          onOpen={(pin) => {
            setAskingPin(false);
            setSetupPin(pin);
          }}
          onClose={() => setAskingPin(false)}
        />
      )}
    </div>
  );
}

function SafeCopies({ health }: { health: HealthStatusDto }): React.JSX.Element {
  const cloud = health.cloudSync;
  return (
    <p className="max-w-xl text-sm text-ink-muted">
      Todo se guarda solo y cada día se hace una copia.
      {health.lastBackupAt && ` La última, ${formatWhen(health.lastBackupAt)}.`}
      {cloud?.configured && !cloud.lastSyncError && ' También hay una copia en internet.'}
      {cloud?.configured && cloud.lastSyncError && (
        <span className="block font-bold text-mango">
          La copia en internet no está subiendo. Se puede seguir vendiendo; avísale a quien instaló
          el programa.
        </span>
      )}
    </p>
  );
}

function SetupDoor({
  onOpen,
  onClose,
}: {
  onOpen: (pin: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [pin, setPin] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const open = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await posClient.openSetup(pin.trim());
      onOpen(pin.trim());
    } catch (err) {
      setPin('');
      setProblem(errorMessage(err));
    }
  };

  return (
    <Modal
      title="Instalación"
      subtitle="Para quien instaló el programa: impresora, internet y PIN. Para vender no hace falta entrar."
      onClose={onClose}
    >
      <form onSubmit={(e) => void open(e)}>
        <Field label="PIN del encargado">
          <PinInput value={pin} onChange={setPin} autoFocus />
        </Field>
        {problem && (
          <p role="alert" className="mt-2 text-sm font-bold text-chile">
            {problem}
          </p>
        )}
        <ModalActions>
          <Button variant="ghost" size="lg" onClick={onClose}>
            Volver
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={!pin.trim()}>
            Entrar
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
