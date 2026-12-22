import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import type { PrinterConfigDto, SystemPrinterDto } from '../../../application/hardware-types';
import { posClient } from '../../api';
import { Badge } from '../ui/Badge';
import { Button, Field } from '../ui/controls';
import { useHardware } from './HardwareContext';

export function PrinterConfigSection({
  isOpen,
  onRefresh,
  onNotify,
}: {
  isOpen: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}): React.JSX.Element {
  const { printerStatus, settings, updateSettings } = useHardware();
  const [printers, setPrinters] = useState<SystemPrinterDto[]>([]);
  const [printerCfg, setPrinterCfg] = useState<PrinterConfigDto>({
    deviceName: null,
    paperWidthMm: settings.printerPaperMm,
    openCashDrawer: settings.openCashDrawer,
  });
  const [printingTest, setPrintingTest] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    void Promise.all([posClient.listPrinters(), posClient.getPrinterConfig()])
      .then(([list, cfg]) => {
        setPrinters(list);
        setPrinterCfg(cfg);
      })
      .catch(() => {
        setPrinters([]);
      });
  }, [isOpen]);

  const handleSavePrinter = async (next: PrinterConfigDto) => {
    setPrinterCfg(next);
    updateSettings({ printerPaperMm: next.paperWidthMm, openCashDrawer: next.openCashDrawer });
    try {
      await posClient.configurePrinter(next);
      await onRefresh();
      onNotify(
        next.deviceName
          ? `Impresora configurada: ${next.deviceName}`
          : 'Impresora en modo simulado',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const handlePrintTest = async () => {
    setPrintingTest(true);
    try {
      const res = await posClient.printTestTicket();
      if (res.printed) {
        onNotify(`Ticket de prueba enviado (${printerCfg.paperWidthMm} mm)`);
      } else {
        onNotify(res.error ?? 'No hay impresora seleccionada.', 'error');
      }
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setPrintingTest(false);
    }
  };

  return (
    <section className="border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-extrabold text-ink">
          <Printer className="h-5 w-5 text-cobalt" />
          Impresora de tickets térmica
        </h3>
        <Badge tone={printerStatus === 'ready' ? 'success' : printerStatus === 'error' ? 'danger' : 'warning'}>
          {printerStatus === 'ready'
            ? `Lista (${printerCfg.deviceName ?? 'Windows'})`
            : printerStatus === 'error'
              ? 'Con error'
              : 'Sin impresora seleccionada'}
        </Badge>
      </div>

      <div className="mt-3 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
          <Field label="Impresora de Windows">
            <select
              value={printerCfg.deviceName ?? ''}
              onChange={(e) =>
                void handleSavePrinter({ ...printerCfg, deviceName: e.target.value || null })
              }
              className="field-control"
            >
              <option value="">Simulada (sin imprimir en papel)</option>
              {printers.map((pr) => (
                <option key={pr.name} value={pr.name}>
                  {pr.displayName} {pr.isDefault ? '(Predeterminada)' : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Papel">
            <select
              value={printerCfg.paperWidthMm}
              onChange={(e) =>
                void handleSavePrinter({
                  ...printerCfg,
                  paperWidthMm: Number(e.target.value) as 58 | 80,
                })
              }
              className="field-control"
            >
              <option value={80}>80 mm</option>
              <option value={58}>58 mm</option>
            </select>
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink-muted">
            Si la impresora falla o no tiene papel, la venta se guarda igual y puedes copiar para
            WhatsApp.
          </p>
          <Button size="sm" disabled={printingTest} onClick={() => void handlePrintTest()}>
            {printingTest ? 'Imprimiendo…' : 'Imprimir prueba'}
          </Button>
        </div>
      </div>
    </section>
  );
}
