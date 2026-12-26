import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { SerialPortInfoDto } from '../../../application/hardware-types';
import { isScaleActiveInScreen, type Screen } from '../../../domain/hardware';
import { posClient } from '../../api';
import { beep } from '../../beep';
import type { Notify } from '../layout/navigation-types';
import {
  type HardwareDevice,
  type HardwareSettings,
  loadHardwareSettings,
  saveHardwareSettings,
} from './hardware-settings';
import { SerialPortPicker } from './SerialPortPicker';
import { type ScanInfo, useBarcodeScanner } from './useBarcodeScanner';
import { type ScaleApi, useScale } from './useScale';

export type PrinterStatus = 'ready' | 'simulated' | 'error';

interface HardwareContextValue {
  scale: ScaleApi;
  printerStatus: PrinterStatus;
  lastScan: (ScanInfo & { atMs: number }) | null;
  settings: HardwareSettings;
  updateSettings: (patch: Partial<HardwareSettings>) => void;
  markTested: (device: HardwareDevice) => void;
  /** Runs a code as if the scanner had read it. */
  simulateScan: (code: string) => void;
}

const HardwareContext = createContext<HardwareContextValue | null>(null);

export function HardwareProvider({
  screen,
  onBarcodeScanned,
  printerStatus,
  onNotify,
  children,
}: {
  screen: Screen;
  /** Returns whether the code was understood, for the sound. */
  onBarcodeScanned: (barcode: string) => boolean;
  printerStatus: PrinterStatus;
  onNotify: Notify;
  children: React.ReactNode;
}): React.JSX.Element {
  const [settings, setSettings] = useState<HardwareSettings>(loadHardwareSettings);
  const [lastScan, setLastScan] = useState<(ScanInfo & { atMs: number }) | null>(null);
  const [ports, setPorts] = useState<SerialPortInfoDto[] | null>(null);

  useEffect(() => saveHardwareSettings(settings), [settings]);
  const updateSettings = useCallback(
    (patch: Partial<HardwareSettings>) => setSettings((prev) => ({ ...prev, ...patch })),
    [],
  );
  const markTested = useCallback(
    (device: HardwareDevice) =>
      setSettings((prev) => ({
        ...prev,
        testedAt: { ...prev.testedAt, [device]: new Date().toISOString() },
      })),
    [],
  );

  const scale = useScale(isScaleActiveInScreen(screen), settings, updateSettings);
  // Ajustes says it next to the scale; anywhere else it would go unnoticed.
  useEffect(() => {
    if (scale.error && screen !== 'settings') onNotify(scale.error, 'error');
    // Only when it happens, not when moving to another screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale.error]);
  useEffect(() => {
    if (
      scale.mode === 'live' &&
      scale.stable &&
      (scale.netMilli ?? 0) > 0 &&
      !settings.testedAt.scale
    ) {
      markTested('scale');
    }
  }, [scale.mode, scale.stable, scale.netMilli, settings.testedAt.scale, markTested]);

  const handleScan = useCallback(
    (scan: ScanInfo) => {
      setLastScan({ ...scan, atMs: Date.now() });
      const understood = onBarcodeScanned(scan.code);
      beep(understood ? 'ok' : 'error');
    },
    [onBarcodeScanned],
  );
  useBarcodeScanner((scan) => {
    markTested('scanner');
    handleScan(scan);
  });

  // In the installed app Windows does not show its own list of ports: we show ours.
  useEffect(() => posClient.onSerialPortPicker?.(setPorts), []);
  const choosePort = (portId: string) => {
    setPorts(null);
    void posClient.chooseSerialPort?.(portId);
  };

  const value = useMemo(
    () => ({
      scale,
      printerStatus,
      lastScan,
      settings,
      updateSettings,
      markTested,
      simulateScan: (code: string) => handleScan({ code, averageGapMs: 0, suffix: 'none' }),
    }),
    [scale, printerStatus, lastScan, settings, updateSettings, markTested, handleScan],
  );

  return (
    <HardwareContext.Provider value={value}>
      {children}
      {ports && <SerialPortPicker ports={ports} onChoose={choosePort} />}
    </HardwareContext.Provider>
  );
}

export function useHardware(): HardwareContextValue {
  const ctx = useContext(HardwareContext);
  if (!ctx) throw new Error('useHardware must be used within a HardwareProvider');
  return ctx;
}
