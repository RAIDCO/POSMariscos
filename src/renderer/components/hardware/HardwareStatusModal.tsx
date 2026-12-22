import React, { useState } from 'react';
import { Barcode, Plug, RefreshCw, RotateCcw, Scale, Unplug } from 'lucide-react';
import type { ProductDto } from '../../../application/types';
import type { ScaleProtocol } from '../../../domain/hardware';
import { Badge } from '../ui/Badge';
import { Button, Field } from '../ui/controls';
import { Modal } from '../ui/Modal';
import { useHardware } from './HardwareContext';
import { PrinterConfigSection } from './PrinterConfigSection';

export function HardwareStatusModal({
  products,
  onRefresh,
  onNotify,
}: {
  products: ProductDto[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}): React.JSX.Element | null {
  const {
    isHardwareModalOpen,
    closeHardwareModal,
    scaleReading,
    netWeightKg,
    scaleStatus,
    scalePurpose,
    scaleConnectedMode,
    serialSupported,
    serialError,
    lastRawFrame,
    pendingSerialPorts,
    settings,
    updateSettings,
    setSimulatedWeightKg,
    ingestRawScaleFrame,
    tareScale,
    connectTorreyScale,
    chooseElectronSerialPort,
    cancelElectronSerialPicker,
    disconnectTorreyScale,
    pollScaleNow,
    triggerBarcodeScan,
  } = useHardware();

  const [rawSerialInput, setRawSerialInput] = useState<string>('  1.650 kg');
  const [manualBarcodeInput, setManualBarcodeInput] = useState<string>(
    products.find((p) => p.barcode)?.barcode ?? '7509998887776',
  );

  if (!isHardwareModalOpen) return null;

  const barcodeProducts = products.filter((p) => p.barcode);
  const isLiveScale = scaleConnectedMode === 'serial';
  const isConnecting = scaleConnectedMode === 'connecting';

  return (
    <Modal
      title="Báscula Torrey PCR, lector e impresora"
      subtitle={scalePurpose}
      maxWidthClass="max-w-xl"
      onClose={closeHardwareModal}
    >
      <div className="space-y-5">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <Scale className="h-5 w-5 text-cobalt" />
              Báscula Torrey PCR (RS-232 / USB-Serial)
            </h3>
            <Badge tone={isLiveScale ? 'success' : scaleStatus !== 'ok' ? 'danger' : 'warning'}>
              {isLiveScale ? 'Conectada en vivo' : isConnecting ? 'Conectando…' : 'Modo simulador'}
            </Badge>
          </div>

          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl bg-hielo px-4 py-3">
              <div>
                <span className="numerals text-5xl font-bold text-ink">
                  {scaleStatus === 'overload' ? '----' : netWeightKg.toFixed(3)}
                </span>
                <span className="ml-1.5 text-sm font-bold text-ink-muted">kg</span>
                <div className="text-xs font-bold text-ink-muted">
                  {scaleStatus === 'overload'
                    ? 'Sobrecarga en plato'
                    : scaleStatus === 'negative'
                      ? 'Peso negativo (presiona CERO en la Torrey)'
                      : scaleReading.stable
                        ? 'Peso estable'
                        : 'Estabilizando lectura…'}
                  {lastRawFrame ? ` • Trama: "${lastRawFrame}"` : ''}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {isLiveScale ? (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => void pollScaleNow()}>
                      <RefreshCw className="h-3.5 w-3.5" /> Leer (P)
                    </Button>
                    <Button size="sm" variant="quiet" onClick={tareScale}>
                      <RotateCcw className="h-3.5 w-3.5" /> Tara bolsa
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void disconnectTorreyScale()}>
                      <Unplug className="h-3.5 w-3.5" /> Desconectar
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!serialSupported || isConnecting}
                    onClick={() => void connectTorreyScale()}
                  >
                    <Plug className="h-3.5 w-3.5" />
                    {isConnecting ? 'Buscando COM…' : 'Conectar Torrey PCR (USB/COM)'}
                  </Button>
                )}
              </div>
            </div>

            {pendingSerialPorts && pendingSerialPorts.length > 0 && (
              <div className="space-y-2 rounded-xl border border-cobalt/40 bg-cobalt-wash p-3">
                <div className="text-sm font-bold text-cobalt">
                  Elige el puerto USB/COM donde está conectada tu Torrey PCR:
                </div>
                <div className="flex flex-wrap gap-2">
                  {pendingSerialPorts.map((p) => (
                    <Button key={p.portId} size="sm" variant="primary" onClick={() => void chooseElectronSerialPort(p.portId)}>
                      {p.portName} — {p.displayName}
                    </Button>
                  ))}
                  <Button size="sm" variant="ghost" onClick={() => void cancelElectronSerialPicker()}>
                    Cancelar
                  </Button>
                </div>
              </div>
            )}

            {serialError && <p className="rounded-lg bg-chile-wash px-3 py-2 text-sm font-bold text-chile">{serialError}</p>}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Modelo / protocolo">
                <select
                  value={settings.scaleProtocol}
                  onChange={(e) => updateSettings({ scaleProtocol: e.target.value as ScaleProtocol })}
                  className="field-control"
                >
                  <option value="TORREY_PCR">Torrey PCR / L-PCR / L-EQ (Comando P)</option>
                  <option value="TORREY_CONTINUOUS">Torrey envío continuo / tecla PRINT</option>
                  <option value="RHINO">Rhino (BAR-8 / BAPCA)</option>
                  <option value="GENERIC">CAS / Tecnocor / ASCII genérico</option>
                </select>
              </Field>
              <Field label="Velocidad (Baudios)">
                <select
                  value={settings.scaleBaudRate}
                  onChange={(e) => updateSettings({ scaleBaudRate: Number(e.target.value) })}
                  className="field-control"
                >
                  <option value={9600}>9600 bps (Estándar Torrey PCR)</option>
                  <option value={19200}>19200 bps</option>
                  <option value={4800}>4800 bps</option>
                </select>
              </Field>
            </div>

            {!isLiveScale && (
              <div className="space-y-2 rounded-xl border border-line bg-hielo/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink-muted">Pruebas sin cable (simulador):</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[0.5, 1.25, 2.45, 5].map((kg) => (
                      <Button key={kg} size="sm" variant="secondary" onClick={() => setSimulatedWeightKg(kg, true)}>
                        {kg.toFixed(2)} kg
                      </Button>
                    ))}
                    <Button size="sm" variant="quiet" onClick={tareScale}>0.000</Button>
                  </div>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (ingestRawScaleFrame(rawSerialInput)) {
                      onNotify(`Trama Torrey leída: "${rawSerialInput.trim()}"`);
                    } else {
                      onNotify('No se reconoció peso en esa trama. Ejemplo Torrey: "  1.250 kg"', 'error');
                    }
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    aria-label="Probar trama Torrey"
                    value={rawSerialInput}
                    onChange={(e) => setRawSerialInput(e.target.value)}
                    className="field-control font-mono text-sm"
                  />
                  <Button type="submit" size="sm">Probar trama</Button>
                </form>
              </div>
            )}
          </div>
        </section>

        <section className="border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <Barcode className="h-5 w-5 text-cobalt" />
              Lector de códigos (USB)
            </h3>
            <Badge tone={settings.scannerEnabled ? 'success' : 'neutral'}>
              {settings.scannerEnabled ? 'Escuchando' : 'Apagado'}
            </Badge>
          </div>
          <div className="mt-3 space-y-3">
            <p className="text-sm text-ink-muted">
              Funciona sin hacer clic en el buscador. En Vender agrega piezas o abre la Torrey si es por kilo.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualBarcodeInput.trim()) return;
                closeHardwareModal();
                triggerBarcodeScan(manualBarcodeInput.trim());
              }}
              className="flex flex-wrap gap-2"
            >
              <select
                aria-label="Código de prueba"
                value={manualBarcodeInput}
                onChange={(e) => setManualBarcodeInput(e.target.value)}
                className="field-control min-w-0 flex-1"
              >
                {barcodeProducts.map((p) => (
                  <option key={p.id} value={p.barcode ?? ''}>
                    {p.name} ({p.barcode})
                  </option>
                ))}
                <option value="7509998887776">Código nuevo de prueba (7509998887776)</option>
              </select>
              <Button type="submit" variant="primary">Simular escaneo</Button>
            </form>
          </div>
        </section>

        <PrinterConfigSection isOpen={isHardwareModalOpen} onRefresh={onRefresh} onNotify={onNotify} />
      </div>
    </Modal>
  );
}
