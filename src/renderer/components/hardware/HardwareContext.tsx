import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { SerialPortInfoDto } from '../../../application/hardware-types';
import {
  type ActivePosScreenContext,
  applyContainerTare,
  createScaleStabilityTracker,
  isScaleActiveInScreen,
  normalizeScaleProtocol,
  parseScaleFrameDetailed,
  type ScaleProtocol,
  type ScaleReading,
  type ScaleStatus,
} from '../../../domain/hardware';
import { posClient } from '../../api';
import { getWebSerial, isWebSerialSupported, TorreySerialController } from './torrey-serial';
import { useBarcodeWedge } from './useBarcodeWedge';

export interface HardwareSettings {
  scaleProtocol: ScaleProtocol;
  scaleComPort: string;
  scaleBaudRate: number;
  printerPaperMm: 58 | 80;
  openCashDrawer: boolean;
  scannerEnabled: boolean;
}

export type PrinterStatus = 'ready' | 'simulated' | 'error';
export type ScaleConnectionMode = 'serial' | 'connecting' | 'simulated';

interface HardwareContextValue {
  scaleReading: ScaleReading;
  netWeightMilli: number;
  netWeightKg: number;
  containerTareMilli: number;
  scaleStatus: ScaleStatus;
  scaleActive: boolean;
  scalePurpose: string;
  scaleConnectedMode: ScaleConnectionMode;
  serialSupported: boolean;
  serialError: string | null;
  lastRawFrame: string | null;
  pendingSerialPorts: SerialPortInfoDto[] | null;
  printerStatus: PrinterStatus;
  lastScannedBarcode: { code: string; atMs: number } | null;
  settings: HardwareSettings;
  updateSettings: (partial: Partial<HardwareSettings>) => void;
  setSimulatedWeightKg: (kg: number, stable?: boolean) => void;
  ingestRawScaleFrame: (rawFrame: string) => boolean;
  tareScale: () => void;
  clearContainerTare: () => void;
  connectTorreyScale: () => Promise<void>;
  chooseElectronSerialPort: (portId: string) => Promise<void>;
  cancelElectronSerialPicker: () => Promise<void>;
  disconnectTorreyScale: () => Promise<void>;
  pollScaleNow: () => Promise<void>;
  triggerBarcodeScan: (barcode: string) => void;
  clearLastScannedBarcode: () => void;
  openHardwareModal: () => void;
  closeHardwareModal: () => void;
  isHardwareModalOpen: boolean;
}

const DEFAULT_SETTINGS: HardwareSettings = {
  scaleProtocol: 'TORREY_PCR',
  scaleComPort: 'COM3',
  scaleBaudRate: 9600,
  printerPaperMm: 80,
  openCashDrawer: true,
  scannerEnabled: true,
};

const INITIAL_READING: ScaleReading = {
  weightMilli: 0,
  weightKg: 0,
  stable: true,
  unit: 'kg',
  status: 'ok',
  rawFrame: '0.000 kg',
};

const HardwareContext = createContext<HardwareContextValue | null>(null);

export function HardwareProvider({
  screenContext,
  onBarcodeScanned,
  printerStatus,
  children,
}: {
  screenContext: ActivePosScreenContext;
  onBarcodeScanned: (barcode: string) => void;
  printerStatus: PrinterStatus;
  children: React.ReactNode;
}): React.JSX.Element {
  const [settings, setSettings] = useState<HardwareSettings>(() => {
    try {
      const saved = localStorage.getItem('pos_hardware_settings');
      if (!saved) return DEFAULT_SETTINGS;
      const parsed = JSON.parse(saved) as Partial<HardwareSettings> & { scaleProtocol?: string };
      return { ...DEFAULT_SETTINGS, ...parsed, scaleProtocol: normalizeScaleProtocol(parsed.scaleProtocol) };
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [scaleReading, setScaleReading] = useState<ScaleReading>(INITIAL_READING);
  const [scaleStatus, setScaleStatus] = useState<ScaleStatus>('ok');
  const [containerTareMilli, setContainerTareMilli] = useState<number>(0);
  const [scaleConnectedMode, setScaleConnectedMode] = useState<ScaleConnectionMode>('simulated');
  const [serialError, setSerialError] = useState<string | null>(null);
  const [lastRawFrame, setLastRawFrame] = useState<string | null>(null);
  const [pendingSerialPorts, setPendingSerialPorts] = useState<SerialPortInfoDto[] | null>(null);
  const [lastScannedBarcode, setLastScannedBarcode] = useState<{ code: string; atMs: number } | null>(null);
  const [isHardwareModalOpen, setIsHardwareModalOpen] = useState<boolean>(false);

  const serialControllerRef = useRef<TorreySerialController>(new TorreySerialController());
  const stabilityRef = useRef(createScaleStabilityTracker(2, 2));
  const { active: scaleActive, purpose: scalePurpose } = isScaleActiveInScreen(screenContext);
  const serialSupported = isWebSerialSupported();

  const applyParsedFrame = useCallback((rawFrame: string): boolean => {
    setLastRawFrame(rawFrame.trim() || null);
    const parsed = parseScaleFrameDetailed(rawFrame);
    if (parsed.kind === 'weight') {
      setScaleStatus('ok');
      setScaleReading(stabilityRef.current.push(parsed));
      return true;
    }
    if (parsed.kind === 'negative' || parsed.kind === 'overload') {
      stabilityRef.current.reset();
      setScaleStatus(parsed.kind);
      setScaleReading({ ...INITIAL_READING, status: parsed.kind, stable: false, rawFrame: parsed.rawFrame });
      return true;
    }
    return false;
  }, []);

  const updateSettings = useCallback((partial: Partial<HardwareSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem('pos_hardware_settings', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!posClient.onSerialPortPicker) return;
    return posClient.onSerialPortPicker((ports) => {
      if (ports.length === 0) {
        setPendingSerialPorts(null);
        setSerialError('No se detectó ningún puerto COM/USB conectado. Revisa el cable de la Torrey PCR.');
      } else {
        setPendingSerialPorts(ports);
      }
    });
  }, []);

  useEffect(() => {
    const serial = getWebSerial();
    const controller = serialControllerRef.current;
    if (!serial) return;
    let cancelled = false;
    void serial.getPorts().then(async (ports) => {
      if (cancelled || !ports[0]) return;
      try {
        setScaleConnectedMode('connecting');
        stabilityRef.current.reset();
        await controller.connect(ports[0], settings.scaleBaudRate, settings.scaleProtocol, {
          onFrame: applyParsedFrame,
          onDisconnect: () => setScaleConnectedMode('simulated'),
          onError: setSerialError,
        });
        if (!cancelled) {
          setScaleConnectedMode('serial');
          setSerialError(null);
        }
      } catch {
        if (!cancelled) setScaleConnectedMode('simulated');
      }
    });
    return () => {
      cancelled = true;
      void controller.disconnect();
    };
    // Auto-reconnect once on startup using saved baudRate/protocol
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    serialControllerRef.current.setPolling(scaleActive || isHardwareModalOpen, settings.scaleProtocol);
  }, [scaleActive, isHardwareModalOpen, settings.scaleProtocol, scaleConnectedMode]);

  const connectTorreyScale = useCallback(async () => {
    const serial = getWebSerial();
    if (!serial) {
      setSerialError('Este navegador no soporta puerto serie USB/COM. Abre la app de escritorio.');
      return;
    }
    setSerialError(null);
    setScaleConnectedMode('connecting');
    try {
      const port = await serial.requestPort();
      setPendingSerialPorts(null);
      stabilityRef.current.reset();
      await serialControllerRef.current.connect(port, settings.scaleBaudRate, settings.scaleProtocol, {
        onFrame: applyParsedFrame,
        onDisconnect: () => setScaleConnectedMode('simulated'),
        onError: setSerialError,
      });
      setScaleConnectedMode('serial');
      setContainerTareMilli(0);
    } catch (err) {
      setPendingSerialPorts(null);
      setScaleConnectedMode('simulated');
      const msg = err instanceof Error ? err.message : String(err);
      if (!/No port selected|cancelled|NotFoundError/i.test(msg)) {
        setSerialError(`No se pudo abrir el puerto (${msg}). Verifica que otro programa no esté usando ese COM.`);
      }
    }
  }, [settings.scaleBaudRate, settings.scaleProtocol, applyParsedFrame]);

  const chooseElectronSerialPort = useCallback(async (portId: string) => {
    setPendingSerialPorts(null);
    await posClient.chooseSerialPort?.(portId);
  }, []);

  const cancelElectronSerialPicker = useCallback(async () => {
    setPendingSerialPorts(null);
    setScaleConnectedMode('simulated');
    await posClient.chooseSerialPort?.('');
  }, []);

  const disconnectTorreyScale = useCallback(async () => {
    await serialControllerRef.current.disconnect();
    stabilityRef.current.reset();
    setScaleConnectedMode('simulated');
    setScaleReading(INITIAL_READING);
    setScaleStatus('ok');
    setContainerTareMilli(0);
  }, []);

  const setSimulatedWeightKg = useCallback((kg: number, stable = true) => {
    const clamped = Math.max(0, Math.min(999, kg));
    applyParsedFrame(`${stable ? 'ST' : 'US'},GS,+ ${clamped.toFixed(3)}kg`);
  }, [applyParsedFrame]);

  const tareScale = useCallback(() => {
    if (scaleConnectedMode === 'serial') setContainerTareMilli(scaleReading.weightMilli);
    else { setContainerTareMilli(0); setSimulatedWeightKg(0, true); }
  }, [scaleConnectedMode, scaleReading.weightMilli, setSimulatedWeightKg]);

  const triggerBarcodeScan = useCallback((barcode: string) => {
    const cleaned = barcode.trim();
    if (!cleaned) return;
    setLastScannedBarcode({ code: cleaned, atMs: Date.now() });
    onBarcodeScanned(cleaned);
  }, [onBarcodeScanned]);

  useBarcodeWedge(settings.scannerEnabled, triggerBarcodeScan);
  const netWeightMilli = applyContainerTare(scaleReading.weightMilli, containerTareMilli);

  return (
    <HardwareContext.Provider
      value={{
        scaleReading, netWeightMilli, netWeightKg: netWeightMilli / 1000, containerTareMilli,
        scaleStatus, scaleActive, scalePurpose, scaleConnectedMode, serialSupported, serialError,
        lastRawFrame, pendingSerialPorts, printerStatus, lastScannedBarcode, settings,
        updateSettings, setSimulatedWeightKg, ingestRawScaleFrame: applyParsedFrame, tareScale,
        clearContainerTare: () => setContainerTareMilli(0),
        connectTorreyScale, chooseElectronSerialPort, cancelElectronSerialPicker, disconnectTorreyScale,
        pollScaleNow: () => serialControllerRef.current.pollOnce(),
        triggerBarcodeScan, clearLastScannedBarcode: () => setLastScannedBarcode(null),
        openHardwareModal: () => setIsHardwareModalOpen(true),
        closeHardwareModal: () => setIsHardwareModalOpen(false),
        isHardwareModalOpen,
      }}
    >
      {children}
    </HardwareContext.Provider>
  );
}

export function useHardware(): HardwareContextValue {
  const ctx = useContext(HardwareContext);
  if (!ctx) throw new Error('useHardware must be used within a HardwareProvider');
  return ctx;
}
