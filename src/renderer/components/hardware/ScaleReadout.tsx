import React from 'react';
import { X } from 'lucide-react';
import { LineArt } from '../art/LineArt';
import { Button } from '../ui/controls';
import { useHardware } from './HardwareContext';
import type { ScaleApi } from './useScale';

export function describeScale(scale: ScaleApi): { text: string; tone: string } {
  if (scale.mode === 'off') return { text: 'Sin conectar', tone: 'text-ink-muted' };
  if (scale.mode === 'connecting') return { text: 'Conectando…', tone: 'text-ink-muted' };
  switch (scale.state) {
    case 'overload':
      return { text: 'Demasiado peso, quita algo', tone: 'text-chile' };
    case 'negative':
      return {
        text: 'Bajo cero: presiona CERO en la báscula',
        tone: 'text-chile',
      };
    case 'silent':
      return { text: 'No contesta. ¿Está prendida?', tone: 'text-chile' };
    case 'waiting':
      return { text: 'Esperando peso…', tone: 'text-ink-muted' };
    default:
      return scale.stable
        ? { text: 'Peso firme', tone: 'text-limon' }
        : { text: 'Moviéndose…', tone: 'text-mango' };
  }
}

export const formatKg = (milli: number | null): string =>
  milli === null ? '--.---' : (milli / 1000).toFixed(3);

/** The weight at the top of Vender, or the way to connect the scale while there is none. */
export function ScaleChip(): React.JSX.Element {
  const { scale } = useHardware();
  const status = describeScale(scale);

  if (scale.mode === 'off' || scale.mode === 'connecting') {
    return (
      <button
        type="button"
        disabled={scale.mode === 'connecting'}
        onClick={() => void scale.connect()}
        title="Préndela, conecta su cable USB y toca aquí"
        className="flex min-h-12 shrink-0 items-center gap-2.5 rounded-[10px] border border-line bg-surface px-3 text-left transition-colors hover:border-line-strong"
      >
        <LineArt name="scale" className="h-7 w-7 text-ink-faint" />
        <span className="hidden max-w-20 text-[13px] leading-tight font-bold text-ink-muted xl:block">
          {scale.mode === 'connecting' ? 'Buscando la báscula…' : 'Conectar báscula'}
        </span>
      </button>
    );
  }

  const practice = scale.mode === 'practice';
  return (
    <div
      className={`flex min-h-12 shrink-0 items-center gap-2.5 rounded-[10px] border px-3 ${
        practice ? 'border-mango bg-mango-wash' : 'border-line bg-surface'
      }`}
    >
      <LineArt name="scale" filled className="h-7 w-7 text-pino" />
      <span>
        <span className="block leading-none whitespace-nowrap">
          <span className="numerals text-[26px] font-bold text-ink">
            {formatKg(scale.netMilli)}
          </span>
          <span className="ml-1 text-sm font-bold text-ink-muted">kg</span>
        </span>
        <span
          className={`block text-[12px] leading-tight font-bold ${practice || scale.tareMilli > 0 ? 'text-mango' : status.tone}`}
        >
          {practice
            ? 'Peso de práctica'
            : scale.tareMilli > 0 && scale.state === 'ok'
              ? `Menos charola ${formatKg(scale.tareMilli)}`
              : status.text}
        </span>
      </span>
    </div>
  );
}

/** Weight with its "use it" button, inside the forms where something is weighed. */
export function ScaleCaptureBar({
  onUseWeight,
}: {
  onUseWeight: (kg: string) => void;
}): React.JSX.Element {
  const { scale } = useHardware();
  const status = describeScale(scale);

  if (scale.mode === 'off' || scale.mode === 'connecting') {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <LineArt name="scale" className="h-6 w-6 text-ink-faint" />
        <span>
          {scale.mode === 'connecting' ? 'Conectando la báscula…' : 'Escribe el peso, o '}
          {scale.mode === 'off' && (
            <button
              type="button"
              onClick={() => void scale.connect()}
              className="font-bold text-pino underline"
            >
              conecta la báscula
            </button>
          )}
          {scale.mode === 'off' && ' para que se llene sola.'}
        </span>
      </p>
    );
  }

  const ready = scale.netMilli !== null && scale.netMilli > 0 && scale.stable;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-hielo px-4 py-3">
      <div>
        <div className="flex items-baseline gap-1.5">
          <span className="numerals text-[40px] font-bold text-ink">
            {formatKg(scale.netMilli)}
          </span>
          <span className="text-sm font-bold text-ink-muted">kg</span>
        </div>
        <div className={`text-[13px] font-bold ${status.tone}`}>
          {status.text}
          {scale.mode === 'practice' && <span className="text-mango"> (peso de práctica)</span>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {scale.tareMilli > 0 ? (
          <Button className="text-mango" onClick={scale.clearTare}>
            Menos charola {formatKg(scale.tareMilli)} kg
            <X className="h-4 w-4" />
          </Button>
        ) : (
          <Button disabled={!ready} onClick={scale.tare}>
            Descontar charola
          </Button>
        )}
        <Button
          variant="primary"
          disabled={!ready}
          onClick={() => onUseWeight(formatKg(scale.netMilli))}
        >
          Usar este peso
        </Button>
      </div>
    </div>
  );
}
