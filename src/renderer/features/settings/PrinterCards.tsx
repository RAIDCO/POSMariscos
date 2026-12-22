import React, { useEffect, useState } from 'react';
import {
  type PrinterConfigDto,
  type PrintResultDto,
  resolvePrintMethod,
  type SystemPrinterDto,
} from '../../../application/hardware-types';
import type { BusinessProfileDto } from '../../../application/store-types';
import {
  buildTestTicket,
  renderTicketText,
  TICKET_COLUMNS,
} from '../../../application/ticket-format';
import { isDesktopApp, posClient } from '../../api';
import type { HardwareDevice } from '../../components/hardware/hardware-settings';
import { useHardware } from '../../components/hardware/HardwareContext';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, FieldGroup, SegmentedControl } from '../../components/ui/controls';
import { Modal } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { TicketPreview } from '../sales/ReceiptModal';
import { DeviceCard, Trouble } from './DeviceCard';

/** The drawer opens through the printer, so both cards share one setup. */
export function PrinterCards({
  business,
  workerId,
  onRefresh,
  onNotify,
}: {
  business: BusinessProfileDto;
  workerId: string;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const { printerStatus, markTested } = useHardware();
  const [printers, setPrinters] = useState<SystemPrinterDto[]>([]);
  const [config, setConfig] = useState<PrinterConfigDto | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadPrinters = async () => {
    try {
      const [list, saved] = await Promise.all([
        posClient.listPrinters(),
        posClient.getPrinterConfig(),
      ]);
      setPrinters(list);
      setConfig(saved);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };
  useEffect(() => {
    void loadPrinters();
    // Once when the page opens; "Buscar otra vez" repeats it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!config) return <></>;

  const save = async (patch: Partial<PrinterConfigDto>) => {
    try {
      setConfig(await posClient.configurePrinter({ ...config, ...patch }));
      await onRefresh();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  const test = async (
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

  const chosen = config.deviceName !== null;
  const direct = resolvePrintMethod(config) === 'direct';

  return (
    <>
      <DeviceCard
        device="printer"
        title="Impresora de tickets"
        status={
          printerStatus === 'ready'
            ? 'Lista'
            : printerStatus === 'error'
              ? 'El último ticket falló'
              : 'Sin elegir'
        }
        statusTone={
          printerStatus === 'ready'
            ? 'text-limon'
            : printerStatus === 'error'
              ? 'text-chile'
              : undefined
        }
      >
        {isDesktopApp() ? (
          <div className="flex items-end gap-2">
            <Field label="¿Cuál es?" className="min-w-0 flex-1">
              <select
                value={config.deviceName ?? ''}
                onChange={(e) => void save({ deviceName: e.target.value || null })}
                className="field-control"
              >
                <option value="">Ninguna por ahora</option>
                {printers.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            </Field>
            <Button variant="ghost" onClick={() => void loadPrinters()}>
              Buscar otra vez
            </Button>
          </div>
        ) : (
          <p className="text-sm text-ink">
            Estás viendo el programa en el navegador. La impresora se elige y se prueba en el
            programa instalado (npm run electron:start).
          </p>
        )}

        <FieldGroup label="Ancho del papel">
          <SegmentedControl<'58' | '80'>
            label="Ancho del papel"
            value={config.paperWidthMm === 58 ? '58' : '80'}
            onChange={(mm) => void save({ paperWidthMm: mm === '58' ? 58 : 80 })}
            options={[
              { value: '58', label: '58 mm, angosto' },
              { value: '80', label: '80 mm, ancho' },
            ]}
          />
        </FieldGroup>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            disabled={!chosen || busy}
            onClick={() =>
              void test(
                'printer',
                () => posClient.printTestTicket(),
                'Ticket de prueba enviado. Revisa que haya salido bien.',
              )
            }
          >
            Imprimir prueba
          </Button>
          <Button onClick={() => setPreview(true)}>Ver cómo sale</Button>
        </div>

        <Trouble title="¿No imprime o salen signos raros?">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Instálala primero en Windows, en Impresoras y escáneres. Si no aparece ahí, aquí
              tampoco.
            </li>
            <li>
              Si dice «Driver» en su caja, instala el que trae. Si no, sirve el de Windows «Generic
              / Text Only».
            </li>
            <li>Si sale papel en blanco o letras sin sentido, cambia la forma de imprimir:</li>
          </ul>
          <SegmentedControl<'direct' | 'driver'>
            label="Forma de imprimir"
            value={direct ? 'direct' : 'driver'}
            onChange={(method) => void save({ method })}
            options={[
              { value: 'direct', label: 'Directo a la impresora' },
              { value: 'driver', label: 'Con el driver de Windows' },
            ]}
          />
        </Trouble>
      </DeviceCard>

      <DeviceCard
        device="drawer"
        title="Cajón de dinero"
        status={
          !chosen
            ? 'Primero elige la impresora'
            : config.openCashDrawer
              ? 'Se abre al cobrar en efectivo'
              : 'No se abre solo'
        }
      >
        <p className="text-sm text-ink">
          Se conecta a la impresora, no a la computadora. Es un cable parecido al del teléfono, en
          el puerto que dice DK o Cash Drawer.
        </p>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={config.openCashDrawer}
            onChange={(e) => void save({ openCashDrawer: e.target.checked })}
            className="h-5 w-5 accent-cobalt"
          />
          Abrirlo solo al cobrar en efectivo
        </label>
        <Button
          disabled={!chosen || !direct || busy}
          onClick={() =>
            void test(
              'drawer',
              () => posClient.openCashDrawer(workerId),
              'Orden enviada. El cajón debió abrirse.',
            )
          }
        >
          Abrir cajón
        </Button>
        {chosen && !direct && (
          <p className="text-sm text-mango">
            Solo abre cuando la impresora trabaja en modo «Directo a la impresora».
          </p>
        )}
      </DeviceCard>

      {preview && (
        <Modal
          title="Así sale el ticket"
          onClose={() => setPreview(false)}
          maxWidthClass="max-w-xl"
        >
          <div className="rounded-xl bg-hielo py-4">
            <TicketPreview
              text={renderTicketText(
                buildTestTicket(business, config.paperWidthMm, new Date().toISOString()),
                TICKET_COLUMNS[config.paperWidthMm],
              )}
            />
          </div>
        </Modal>
      )}
    </>
  );
}
