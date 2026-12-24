import React, { useState } from 'react';
import type { PrintResultDto } from '../../../application/hardware-types';
import type { ProductDto } from '../../../application/types';
import { posClient } from '../../api';
import { DeviceArt } from '../../components/art/DeviceArt';
import type { HardwareDevice } from '../../components/hardware/hardware-settings';
import { useHardware } from '../../components/hardware/HardwareContext';
import { describeScale, formatKg } from '../../components/hardware/ScaleReadout';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Panel } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { findByBarcode } from '../sales/barcode-lookup';

/** Is it working? One line and at most one button for each machine of the counter. */
export function DeviceList({
  products,
  workerId,
  onRegisterBarcode,
  onRefresh,
  onNotify,
}: {
  products: ProductDto[];
  workerId: string;
  onRegisterBarcode: (barcode: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const { scale, lastScan, printerStatus, markTested } = useHardware();
  const [busy, setBusy] = useState(false);
  const found = lastScan ? findByBarcode(products, lastScan.code) : null;
  const scaleStatus = describeScale(scale);
  const hasPrinter = printerStatus !== 'simulated';

  const send = async (
    device: HardwareDevice,
    action: () => Promise<PrintResultDto>,
    done: string,
  ) => {
    setBusy(true);
    try {
      const result = await action();
      await onRefresh();
      if (!result.printed) {
        onNotify(errorMessage(result.error ?? 'No printer configured'), 'error');
        return;
      }
      markTested(device);
      onNotify(done);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="text-lg font-extrabold text-ink">Aparatos</h2>
      <ul className="mt-2">
        <Device
          device="scale"
          title="Báscula"
          status={
            scale.mode === 'live' || scale.mode === 'practice' ? (
              <span className={scaleStatus.tone}>
                {scale.mode === 'practice' && 'De práctica. '}
                {scale.state === 'ok' && (
                  <span className="mr-1.5 text-ink">{formatKg(scale.netMilli)} kg</span>
                )}
                {scaleStatus.text}
              </span>
            ) : scale.mode === 'connecting' ? (
              'Buscándola, tarda unos segundos…'
            ) : (
              'Préndela, conecta su cable USB y toca Conectar.'
            )
          }
          problem={scale.error}
        >
          {scale.mode === 'practice' ? (
            <Button onClick={() => void scale.disconnect()}>Terminar práctica</Button>
          ) : (
            scale.mode !== 'live' && (
              <Button
                variant="primary"
                disabled={scale.mode === 'connecting' || !scale.supported}
                onClick={() => void scale.connect()}
              >
                Conectar
              </Button>
            )
          )}
        </Device>

        <Device
          device="scanner"
          title="Lector de códigos"
          status={
            !lastScan ? (
              'Pasa un producto para probarlo.'
            ) : found ? (
              <span className="text-limon">Leyó {found.product.name}</span>
            ) : (
              `Leyó ${lastScan.code}, que no es de ningún producto.`
            )
          }
        >
          {lastScan && !found && (
            <Button onClick={() => onRegisterBarcode(lastScan.code)}>Registrar producto</Button>
          )}
        </Device>

        <Device
          device="printer"
          title="Impresora"
          status={
            !hasPrinter ? (
              'Todavía no hay. Los tickets se pueden copiar para WhatsApp.'
            ) : printerStatus === 'ready' ? (
              <span className="text-limon">Lista</span>
            ) : (
              'Revisa que esté prendida, con papel y con su cable.'
            )
          }
          problem={printerStatus === 'error' ? 'El último ticket no salió.' : null}
        >
          {hasPrinter && (
            <Button
              disabled={busy}
              onClick={() =>
                void send(
                  'printer',
                  () => posClient.printTestTicket(),
                  'Ticket de prueba enviado. Revisa que haya salido bien.',
                )
              }
            >
              Imprimir prueba
            </Button>
          )}
        </Device>

        <Device
          device="drawer"
          title="Cajón de dinero"
          status={
            hasPrinter ? 'Se abre solo al cobrar en efectivo.' : 'Funciona junto con la impresora.'
          }
        >
          {hasPrinter && (
            <Button
              disabled={busy}
              onClick={() =>
                void send(
                  'drawer',
                  () => posClient.openCashDrawer(workerId),
                  'Orden enviada. El cajón debió abrirse.',
                )
              }
            >
              Abrir cajón
            </Button>
          )}
        </Device>
      </ul>
    </Panel>
  );
}

function Device({
  device,
  title,
  status,
  problem = null,
  children,
}: {
  device: HardwareDevice;
  title: string;
  status: React.ReactNode;
  problem?: string | null;
  children?: React.ReactNode;
}): React.JSX.Element {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-4 last:border-b-0 last:pb-0">
      <DeviceArt device={device} />
      <div className="min-w-0 flex-1 basis-52">
        <h3 className="font-extrabold text-ink">{title}</h3>
        {problem && <p className="text-sm font-bold text-chile">{problem}</p>}
        <p className="text-sm text-ink-muted" aria-live="polite">
          {status}
        </p>
      </div>
      {children}
    </li>
  );
}
