import { normalizeScaleProtocol, type ScaleProtocol } from '../../../domain/hardware';
import type { SerialPortIds, SerialPortLike } from './torrey-serial';

export type HardwareDevice = 'scale' | 'scanner' | 'printer' | 'drawer';

export interface HardwareSettings {
  scaleProtocol: ScaleProtocol;
  scaleBaudRate: number;
  /** The adapter that worked last time, so the program reconnects to that one and no other. */
  scalePort: SerialPortIds | null;
  scannerEnabled: boolean;
  scannerBeep: boolean;
  /** When each device last passed its test on this computer. */
  testedAt: Partial<Record<HardwareDevice, string>>;
}

const DEFAULTS: HardwareSettings = {
  scaleProtocol: 'TORREY_PCR',
  scaleBaudRate: 115200,
  scalePort: null,
  scannerEnabled: true,
  scannerBeep: true,
  testedAt: {},
};

const KEY = 'pos_hardware_settings';

export function loadHardwareSettings(): HardwareSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<HardwareSettings>;
    return {
      ...DEFAULTS,
      ...saved,
      scaleProtocol: normalizeScaleProtocol(saved.scaleProtocol),
    };
  } catch {
    return DEFAULTS;
  }
}

export function saveHardwareSettings(settings: HardwareSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage is full or blocked: the settings last until the program closes.
  }
}

export function isSamePort(port: SerialPortLike, saved: SerialPortIds): boolean {
  const ids = port.getInfo?.() ?? {};
  return ids.usbVendorId === saved.usbVendorId && ids.usbProductId === saved.usbProductId;
}
