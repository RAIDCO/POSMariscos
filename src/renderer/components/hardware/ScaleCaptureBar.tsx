import React from 'react';
import { Printer, RotateCcw, Scale, Settings2 } from 'lucide-react';
import { Button, IconButton } from '../ui/controls';
import { useHardware } from './HardwareContext';

/**
 * Header readout: live Torrey PCR weight on weighing screens, honest mode label
 * (Torrey PCR conectada vs simulada) and printer status. Opens the hardware panel.
 */
export function HardwareHeaderPill(): React.JSX.Element {
  const {
    scaleReading,
    netWeightKg,
    scaleStatus,
    scaleActive,
    scaleConnectedMode,
    printerStatus,
    openHardwareModal,
  } = useHardware();
  const isLive = scaleConnectedMode === 'serial';

  const statusText =
    scaleStatus === 'overload'
      ? 'Sobrecarga'
      : scaleStatus === 'negative'
        ? 'Presiona CERO'
        : isLive
          ? scaleReading.stable
            ? 'Torrey PCR estable'
            : 'Estabilizando…'
          : 'Báscula simulada';

  return (
    <button
      type="button"
      onClick={openHardwareModal}
      title="Báscula Torrey PCR, lector de códigos e impresora"
      className="flex shrink-0 items-center gap-3 rounded-xl border border-line bg-hielo py-1.5 pr-3 pl-3.5 text-left transition-colors hover:border-line-strong"
    >
      <Scale
        className={`h-5 w-5 ${
          scaleStatus !== 'ok'
            ? 'text-chile'
            : isLive && scaleActive
              ? 'text-limon'
              : scaleActive
                ? 'text-cobalt'
                : 'text-ink-faint'
        }`}
      />
      {scaleActive ? (
        <span className="flex items-baseline gap-1.5">
          <span className="numerals text-[26px] font-bold text-ink">
            {scaleStatus === 'overload' ? '----' : netWeightKg.toFixed(3)}
          </span>
          <span className="text-sm font-bold text-ink-muted">kg</span>
        </span>
      ) : (
        <span className="text-sm font-bold text-ink-muted">Báscula en espera</span>
      )}
      <span className="hidden flex-col text-xs leading-tight font-bold text-ink-muted lg:flex">
        <span className={scaleStatus !== 'ok' ? 'text-chile' : isLive ? 'text-limon' : ''}>
          {statusText}
        </span>
        <span className="flex items-center gap-1">
          <Printer className="h-3 w-3" />
          {printerStatus === 'ready'
            ? 'Impresora lista'
            : printerStatus === 'error'
              ? 'Impresora con error'
              : 'Impresora simulada'}
        </span>
      </span>
      <Settings2 className="h-4 w-4 text-ink-faint" />
    </button>
  );
}

/**
 * Inline live Torrey PCR capture bar shown in the weight modal, purchase entry,
 * and inventory adjustment whenever the product is sold by the kilo.
 */
export function InlineScaleCaptureBar({
  onApplyWeightKg,
  label = 'Báscula Torrey PCR',
}: {
  onApplyWeightKg: (formattedKg: string) => void;
  label?: string | undefined;
}): React.JSX.Element {
  const {
    scaleReading,
    netWeightMilli,
    netWeightKg,
    containerTareMilli,
    scaleStatus,
    scaleConnectedMode,
    tareScale,
    clearContainerTare,
    openHardwareModal,
  } = useHardware();
  const hasWeight = scaleStatus === 'ok' && netWeightMilli > 0;
  const isLive = scaleConnectedMode === 'serial';

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
        scaleStatus !== 'ok' ? 'border-chile/40 bg-chile-wash' : 'border-line bg-hielo'
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold text-ink-muted">
          <span>{label}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              isLive ? 'bg-limon-wash text-limon' : 'bg-sunk text-ink-muted'
            }`}
          >
            {isLive ? 'en vivo' : 'simulada'}
          </span>
          {containerTareMilli > 0 && (
            <button
              type="button"
              onClick={clearContainerTare}
              title="Quitar tara de charola/bolsa"
              className="rounded-full bg-cobalt-wash px-2 py-0.5 text-xs text-cobalt hover:underline"
            >
              Tara -{(containerTareMilli / 1000).toFixed(3)} kg ×
            </button>
          )}
        </div>

        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="numerals text-[40px] font-bold text-ink">
            {scaleStatus === 'overload' ? '----' : netWeightKg.toFixed(3)}
          </span>
          <span className="text-sm font-bold text-ink-muted">kg</span>
          <span
            className={`ml-1 text-[13px] font-bold ${
              scaleStatus !== 'ok'
                ? 'text-chile'
                : scaleReading.stable
                  ? 'text-limon'
                  : 'text-mango'
            }`}
          >
            {scaleStatus === 'overload'
              ? 'Sobrecarga'
              : scaleStatus === 'negative'
                ? 'Presiona CERO en la Torrey'
                : scaleReading.stable
                  ? 'Estable'
                  : 'Estabilizando…'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="primary"
          disabled={!hasWeight || !scaleReading.stable}
          onClick={() => onApplyWeightKg(netWeightKg.toFixed(3))}
        >
          <Scale className="h-4 w-4" />
          Usar este peso
        </Button>
        <IconButton
          label={isLive ? 'Descontar charola / bolsa (tara)' : 'Poner la báscula en cero (tara)'}
          onClick={tareScale}
        >
          <RotateCcw className="h-4 w-4" />
        </IconButton>
        <IconButton label="Configurar báscula Torrey PCR" onClick={openHardwareModal}>
          <Settings2 className="h-4 w-4" />
        </IconButton>
      </div>
    </div>
  );
}
