import React from 'react';
import { Delete } from 'lucide-react';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'] as const;

/** Applies one key to a decimal typed so far. `fresh` starts over instead of appending. */
export function pressKey(value: string, key: string, fresh: boolean, maxDecimals: number): string {
  if (key === '⌫') return fresh ? '' : value.slice(0, -1);
  const base = fresh ? '' : value;
  if (key === '.') return base.includes('.') ? base : `${base || '0'}.`;
  const decimals = base.split('.')[1];
  if (decimals !== undefined && decimals.length >= maxDecimals) return base;
  return base === '0' ? key : `${base}${key}`;
}

/** On-screen keys for a touch display or a counter without a keyboard at hand. */
export function NumPad({
  value,
  onChange,
  fresh = false,
  maxDecimals = 2,
  code = false,
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  fresh?: boolean | undefined;
  maxDecimals?: number | undefined;
  /** For a passcode, where a zero at the start counts. */
  code?: boolean | undefined;
  className?: string | undefined;
}): React.JSX.Element {
  const press = (key: string) =>
    code && key !== '⌫' ? value + key : pressKey(value, key, fresh, maxDecimals);
  return (
    <div
      className={`grid grid-cols-3 gap-1.5 ${className}`}
      role="group"
      aria-label="Teclado numérico"
    >
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          // Keeps the cursor in the field, so the physical keyboard goes on working.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(press(key))}
          aria-label={key === '⌫' ? 'Borrar' : key === '.' ? 'Punto' : key}
          disabled={key === '.' && (code || maxDecimals === 0)}
          className={`numerals flex min-h-[54px] items-center justify-center rounded-xl bg-sunk text-[28px] font-bold text-ink transition-colors select-none hover:bg-line active:bg-pino active:text-white disabled:opacity-30 ${
            code && key === '.' ? 'invisible' : ''
          }`}
        >
          {key === '⌫' ? <Delete className="h-6 w-6" /> : key}
        </button>
      ))}
    </div>
  );
}
