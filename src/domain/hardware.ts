import type { Milli } from './money';
import { MILLI_PER_UNIT } from './money';

export type ScaleProtocol = 'TORREY_PCR' | 'TORREY_CONTINUOUS' | 'RHINO' | 'GENERIC';
export type ScaleUnit = 'kg' | 'g' | 'lb';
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
 * Command byte(s) sent over RS-232 to request the current weight.
 * Torrey PCR / L-PCR / L-EQ series respond immediately to ASCII 'P' (0x50).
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
  | { tab: 'sales'; modal?: 'weight' | 'checkout' | 'none' }
  | {
      tab: 'inventory';
      subTab: 'alerts' | 'catalog' | 'purchase' | 'adjust' | 'bulk_prices' | 'new_product';
    }
  | { tab: 'fiado'; subTab: 'accounts' | 'new_customer' }
  | { tab: 'orders'; subTab: 'list' | 'new_order' }
  | { tab: 'management'; subTab: 'cash_cut' | 'sales' | 'profit' | 'system' };

export type BarcodeRoutingDecision =
  | { action: 'ADD_TO_ACTIVE_CART'; barcode: string }
  | { action: 'SELECT_PURCHASE_PRODUCT'; barcode: string }
  | { action: 'SELECT_ADJUST_PRODUCT'; barcode: string }
  | { action: 'FILTER_CATALOG_BY_BARCODE'; barcode: string }
  | { action: 'FILL_NEW_PRODUCT_BARCODE'; barcode: string }
  | { action: 'ADD_TO_NEW_ORDER'; barcode: string }
  | { action: 'IGNORE'; reason: string };

/**
 * Determines whether the digital scale (báscula Torrey PCR) should actively poll/listen
 * and offer weight capture on the current screen.
 */
export function isScaleActiveInScreen(ctx: ActivePosScreenContext): {
  active: boolean;
  purpose: string;
} {
  if (ctx.tab === 'sales') {
    return {
      active: true,
      purpose:
        ctx.modal === 'weight'
          ? 'Capturando peso directo de la Torrey PCR para el producto seleccionado'
          : 'Lista para pesar mariscos en mostrador (Vender)',
    };
  }
  if (ctx.tab === 'inventory' && ctx.subTab === 'purchase') {
    return {
      active: true,
      purpose: 'Lista para pesar cajas variables o kilos recibidos de proveedor',
    };
  }
  if (ctx.tab === 'inventory' && ctx.subTab === 'adjust') {
    return {
      active: true,
      purpose: 'Lista para pesar merma, deshielo o consumo para casa',
    };
  }
  if (ctx.tab === 'orders' && ctx.subTab === 'new_order') {
    return {
      active: true,
      purpose: 'Lista para pesar apartado de pedido especial',
    };
  }
  return {
    active: false,
    purpose: 'En espera (se activa automáticamente en Vender, Compras y Merma)',
  };
}

/**
 * Determines what scanning a barcode with the USB/Serial scanner does
 * depending on which screen the worker currently has open.
 */
export function resolveBarcodeScanRouting(
  rawBarcode: string,
  ctx: ActivePosScreenContext,
): BarcodeRoutingDecision {
  const barcode = rawBarcode.trim();
  if (barcode.length < 3) {
    return { action: 'IGNORE', reason: 'Código demasiado corto' };
  }

  switch (ctx.tab) {
    case 'sales':
      return { action: 'ADD_TO_ACTIVE_CART', barcode };
    case 'inventory':
      if (ctx.subTab === 'purchase') return { action: 'SELECT_PURCHASE_PRODUCT', barcode };
      if (ctx.subTab === 'adjust') return { action: 'SELECT_ADJUST_PRODUCT', barcode };
      if (ctx.subTab === 'new_product') return { action: 'FILL_NEW_PRODUCT_BARCODE', barcode };
      return { action: 'FILTER_CATALOG_BY_BARCODE', barcode };
    case 'orders':
      if (ctx.subTab === 'new_order') return { action: 'ADD_TO_NEW_ORDER', barcode };
      return {
        action: 'IGNORE',
        reason: 'Abre "Nuevo pedido" o "Vender" para usar el lector de barras',
      };
    default:
      return {
        action: 'IGNORE',
        reason: 'El lector de código de barras opera en Vender, Inventario y Pedidos',
      };
  }
}

const OVERLOAD_PATTERN = /^(?:[-=]{4,}|E{3,}|O[VL]|OVER|HH\.?HH|FULL)$/i;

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

  const isExplicitlyStable = upper.startsWith('ST') || /\bST\b/.test(upper);
  const isExplicitlyUnstable =
    upper.startsWith('US') || upper.includes('UNSTABLE') || upper.includes('MOTION');
  const hasExplicitStability = isExplicitlyStable || isExplicitlyUnstable;
  const stable = !isExplicitlyUnstable;

  // Match optional sign, optional spaces (Torrey/Rhino pad between sign and digits), digits, optional unit
  const match = /([+-])?\s*(\d+(?:\.\d+)?)\s*(KG|G|GR|LB|LBS)?/i.exec(cleaned);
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

/** Subtracts a software container tare (bag/tray) from a gross weight without going below zero. */
export function applyContainerTare(grossMilli: Milli, tareMilli: Milli): Milli {
  return Math.max(0, grossMilli - Math.max(0, tareMilli));
}
