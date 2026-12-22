import type { Milli } from './money';
import { MILLI_PER_UNIT } from './money';

export type ScaleProtocol = 'TORREY_PCR' | 'TORREY_CONTINUOUS' | 'RHINO' | 'GENERIC';
export type ScaleUnit = 'kg' | 'g' | 'lb' | 'oz';
export type ScaleStatus = 'ok' | 'negative' | 'overload';

export interface ScaleReading {
  weightMilli: Milli;
  weightKg: number;
  stable: boolean;
  unit: ScaleUnit;
  status: ScaleStatus;
  rawFrame: string;
}

export type ParsedScaleFrame =
  | { kind: 'weight'; reading: ScaleReading; hasExplicitStability: boolean }
  | { kind: 'negative'; rawFrame: string }
  | { kind: 'overload'; rawFrame: string }
  | { kind: 'noise'; rawFrame: string };

/** Normalize persisted legacy protocol ids (e.g. 'TORREY' -> 'TORREY_PCR'). */
export function normalizeScaleProtocol(raw: string | undefined): ScaleProtocol {
  if (raw === 'TORREY_PCR' || raw === 'TORREY') return 'TORREY_PCR';
  if (raw === 'TORREY_CONTINUOUS') return 'TORREY_CONTINUOUS';
  if (raw === 'RHINO') return 'RHINO';
  if (raw === 'GENERIC') return 'GENERIC';
  return 'TORREY_PCR';
}

/**
 * Byte sent to ask for the weight. The Torrey PCR manual (code 13100938, page 18): send an ASCII
 * "P" and the scale answers with the weight and a CR.
 */
export function getScalePollCommand(protocol: ScaleProtocol): Uint8Array | null {
  if (protocol === 'TORREY_PCR') {
    return new Uint8Array([0x50]); // ASCII 'P'
  }
  return null;
}

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 32) out += input[i];
  }
  return out.trim();
}

/**
 * Reassembles fragmented USB-to-RS232 serial chunks (FTDI / CH340 / PL2303)
 * into complete line frames delimited by CR (\r), LF (\n), or ETX (0x03).
 */
export function extractSerialFrames(
  carryBuffer: string,
  incomingChunk: string,
): { frames: string[]; remainder: string } {
  const combined = carryBuffer + incomingChunk;
  const frames: string[] = [];
  let current = '';

  for (let i = 0; i < combined.length; i += 1) {
    const code = combined.charCodeAt(i);
    if (code === 13 || code === 10 || code === 3) {
      const clean = stripControlChars(current);
      if (clean.length > 0) frames.push(clean);
      current = '';
    } else {
      current += combined[i];
    }
  }

  // Guard against unbounded garbage if baud rate is mismatched
  const remainder = current.length > 128 ? current.slice(-64) : current;
  return { frames, remainder };
}

export type ActivePosScreenContext =
  | { tab: 'sales' }
  | {
      tab: 'inventory';
      subTab: 'fridges' | 'catalog' | 'log' | 'purchase' | 'adjust' | 'prices' | 'product';
    }
  | { tab: 'fiado'; subTab: 'accounts' | 'customer' }
  | { tab: 'orders'; subTab: 'list' | 'new_order' }
  | { tab: 'cash'; subTab: 'cut' | 'sales' | 'profit' }
  | {
      tab: 'settings';
      subTab: 'hardware' | 'business' | 'people' | 'cloud' | 'history';
    };

export type BarcodeRoutingDecision =
  | { action: 'ADD_TO_ACTIVE_CART'; barcode: string }
  | { action: 'SELECT_PURCHASE_PRODUCT'; barcode: string }
  | { action: 'SELECT_ADJUST_PRODUCT'; barcode: string }
  | { action: 'OPEN_PRODUCT'; barcode: string }
  | { action: 'FILL_NEW_PRODUCT_BARCODE'; barcode: string }
  | { action: 'ADD_TO_NEW_ORDER'; barcode: string }
  | { action: 'TEST_SCANNER'; barcode: string }
  | { action: 'IGNORE'; reason: string };

/** The scale is only asked for its weight on screens where something gets weighed. */
export function isScaleActiveInScreen(ctx: ActivePosScreenContext): boolean {
  if (ctx.tab === 'sales') return true;
  if (ctx.tab === 'inventory') return ctx.subTab === 'purchase' || ctx.subTab === 'adjust';
  if (ctx.tab === 'orders') return ctx.subTab === 'new_order';
  return ctx.tab === 'settings' && ctx.subTab === 'hardware';
}

/** What scanning a barcode does, depending on the screen that is open. */
export function resolveBarcodeScanRouting(
  rawBarcode: string,
  ctx: ActivePosScreenContext,
): BarcodeRoutingDecision {
  const barcode = rawBarcode.trim();
  if (barcode.length < 3)
    return {
      action: 'IGNORE',
      reason: 'El código salió demasiado corto. Pásalo otra vez.',
    };

  if (ctx.tab === 'sales') return { action: 'ADD_TO_ACTIVE_CART', barcode };
  if (ctx.tab === 'inventory') {
    if (ctx.subTab === 'purchase') return { action: 'SELECT_PURCHASE_PRODUCT', barcode };
    if (ctx.subTab === 'adjust') return { action: 'SELECT_ADJUST_PRODUCT', barcode };
    if (ctx.subTab === 'product') return { action: 'FILL_NEW_PRODUCT_BARCODE', barcode };
    return { action: 'OPEN_PRODUCT', barcode };
  }
  if (ctx.tab === 'orders' && ctx.subTab === 'new_order')
    return { action: 'ADD_TO_NEW_ORDER', barcode };
  if (ctx.tab === 'settings' && ctx.subTab === 'hardware')
    return { action: 'TEST_SCANNER', barcode };
  return {
    action: 'IGNORE',
    reason: 'Para usar el lector, abre Vender o Inventario.',
  };
}

const OVERLOAD_PATTERN = /^(?:[-=]{4,}|E{3,}|O[VL]|OVER(?: ?LOAD)?|OUT OF RANGE|HH\.?HH|FULL)$/i;

/**
 * Detailed ASCII parser for Torrey PCR / L-PCR / L-EQ, Rhino, and CAS scales.
 * Distinguishes valid weights, negative/under-zero readings, overload frames, and serial noise.
 */
export function parseScaleFrameDetailed(rawFrame: string): ParsedScaleFrame {
  const cleaned = stripControlChars(rawFrame);
  if (!cleaned) return { kind: 'noise', rawFrame: '' };

  const upper = cleaned.toUpperCase();
  if (OVERLOAD_PATTERN.test(upper) || upper.includes('OVERLOAD') || upper.includes('EEEE')) {
    return { kind: 'overload', rawFrame: cleaned };
  }
  if (/^NEG\.?$/.test(upper)) return { kind: 'negative', rawFrame: cleaned };

  const isExplicitlyStable = upper.startsWith('ST') || /\bST\b/.test(upper);
  const isExplicitlyUnstable =
    upper.startsWith('US') || upper.includes('UNSTABLE') || upper.includes('MOTION');
  const hasExplicitStability = isExplicitlyStable || isExplicitlyUnstable;
  const stable = !isExplicitlyUnstable;

  // Match optional sign, optional spaces (Torrey/Rhino pad between sign and digits), digits, optional unit
  const match = /([+-])?\s*(\d+(?:\.\d+)?)\s*([A-Z]+)?/i.exec(cleaned);
  if (!match?.[2]) return { kind: 'noise', rawFrame: cleaned };

  if (match[1] === '-') {
    return { kind: 'negative', rawFrame: cleaned };
  }

  const numericValue = Number.parseFloat(match[2]);
  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return { kind: 'noise', rawFrame: cleaned };
  }

  const rawUnit = (match[3] ?? 'KG').toUpperCase();
  let unit: ScaleUnit = 'kg';
  let weightMilli = 0;

  if (rawUnit === 'G' || rawUnit === 'GR') {
    unit = 'g';
    weightMilli = Math.round(numericValue);
  } else if (rawUnit === 'LB' || rawUnit === 'LBS') {
    unit = 'lb';
    weightMilli = Math.round(numericValue * 453.59237);
  } else if (rawUnit === 'OZ') {
    unit = 'oz';
    weightMilli = Math.round(numericValue * 28.349523125);
  } else if (rawUnit !== 'KG') {
    // Reading an unknown unit as kilos would charge the wrong amount.
    return { kind: 'noise', rawFrame: cleaned };
  } else {
    unit = 'kg';
    weightMilli = Math.round(numericValue * MILLI_PER_UNIT);
  }

  return {
    kind: 'weight',
    hasExplicitStability,
    reading: {
      weightMilli,
      weightKg: weightMilli / MILLI_PER_UNIT,
      stable,
      unit,
      status: 'ok',
      rawFrame: cleaned,
    },
  };
}

/**
 * Parses an ASCII frame emitted by a commercial digital scale (Torrey PCR, Rhino, CAS).
 * Returns null for negative, overload, or unparseable frames so they are never sold as weight.
 */
export function parseScaleAsciiFrame(rawFrame: string): ScaleReading | null {
  const parsed = parseScaleFrameDetailed(rawFrame);
  return parsed.kind === 'weight' ? parsed.reading : null;
}

/**
 * Reads the lines of a scale in order. The Torrey PCR sends its state on a line of its own before
 * the weight ("NEG.", "OVER LOAD", "OUT OF RANGE"), so the weight that follows is not for sale.
 */
export function createScaleFrameReader(): {
  read(rawFrame: string): ParsedScaleFrame;
  reset(): void;
} {
  let warning: 'negative' | 'overload' | null = null;
  return {
    read(rawFrame) {
      const parsed = parseScaleFrameDetailed(rawFrame);
      if (parsed.kind === 'weight' && warning) {
        const kind = warning;
        warning = null;
        return { kind, rawFrame: parsed.reading.rawFrame };
      }
      const isWordOnly = !/\d/.test(rawFrame);
      if (parsed.kind !== 'noise') {
        warning =
          isWordOnly && (parsed.kind === 'negative' || parsed.kind === 'overload')
            ? parsed.kind
            : null;
      }
      return parsed;
    },
    reset() {
      warning = null;
    },
  };
}

/**
 * Torrey PCR responses ("  1.250 kg\r") do not include an explicit ST/US stability flag.
 * This stateful pure tracker confirms stability once `requiredMatches` consecutive frames
 * agree within `toleranceMilli` (default ±2 g), while respecting explicit ST/US flags immediately.
 */
export interface ScaleStabilityTracker {
  push(parsed: Extract<ParsedScaleFrame, { kind: 'weight' }>): ScaleReading;
  reset(): void;
}

export function createScaleStabilityTracker(
  requiredMatches = 2,
  toleranceMilli = 2,
): ScaleStabilityTracker {
  let lastMilli: number | null = null;
  let consecutive = 0;

  return {
    push(parsed) {
      const { reading, hasExplicitStability } = parsed;
      if (hasExplicitStability || reading.weightMilli === 0) {
        lastMilli = reading.weightMilli;
        consecutive = reading.stable ? requiredMatches : 0;
        return reading;
      }

      if (lastMilli !== null && Math.abs(reading.weightMilli - lastMilli) <= toleranceMilli) {
        consecutive += 1;
      } else {
        consecutive = 1;
      }
      lastMilli = reading.weightMilli;

      return {
        ...reading,
        stable: consecutive >= requiredMatches,
      };
    },
    reset() {
      lastMilli = null;
      consecutive = 0;
    },
  };
}

/** Serial speeds to try. Torrey recommends 115200 for the PCR; older RS-232 scales use the rest. */
export const SCALE_BAUD_RATES = [115200, 9600, 4800, 2400, 19200] as const;

/**
 * True for text that can only be a weight ("ST,GS,+  1.250kg", "  1.250 kg", "0.000"). Stricter
 * than the parser on purpose: at the wrong speed a port delivers garbage that may contain digits.
 */
export function looksLikeWeightFrame(frame: string): boolean {
  return /^(?:[A-Z]{1,4}[,\s]*)*[+-]?\s*\d{1,3}\.\d{1,4}\s*(?:kg|g|gr|lb|lbs|oz)?$/i.test(
    frame.trim(),
  );
}

/** Subtracts a software container tare (bag/tray) from a gross weight without going below zero. */
export function applyContainerTare(grossMilli: Milli, tareMilli: Milli): Milli {
  return Math.max(0, grossMilli - Math.max(0, tareMilli));
}
