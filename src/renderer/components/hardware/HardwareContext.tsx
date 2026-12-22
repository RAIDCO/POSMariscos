import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { SerialPortInfoDto } from '../../../application/hardware-types';
import { type ActivePosScreenContext, isScaleActiveInScreen } from '../../../domain/hardware';
import { posClient } from '../../api';
import { beep } from '../../beep';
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
  /** Goes to Ajustes > Equipo. */
  openHardwarePage: () => void;
}

const HardwareContext = createContext<HardwareContextValue | null>(null);

export function HardwareProvider({
  screenContext,
  onBarcodeScanned,
  printerStatus,
  onOpenHardwarePage,
  children,
}: {
  screenContext: ActivePosScreenContext;
  /** Returns whether the code was understood, for the sound. */
  onBarcodeScanned: (barcode: string) => boolean;
  printerStatus: PrinterStatus;
  onOpenHardwarePage: () => void;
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

  const scale = useScale(isScaleActiveInScreen(screenContext), settings, updateSettings);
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
      if (settings.scannerBeep) beep(understood ? 'ok' : 'error');
    },
    [onBarcodeScanned, settings.scannerBeep],
  );
  useBarcodeScanner(settings.scannerEnabled, (scan) => {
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
      openHardwarePage: onOpenHardwarePage,
    }),
    [
      scale,
      printerStatus,
      lastScan,
      settings,
      updateSettings,
      markTested,
      handleScan,
      onOpenHardwarePage,
    ],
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
