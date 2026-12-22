import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyContainerTare,
  createScaleFrameReader,
  createScaleStabilityTracker,
  type ScaleProtocol,
} from '../../../domain/hardware';
import { connectScaleAutomatically, type ScaleLink } from './detect-scale';
import { type HardwareSettings, isSamePort } from './hardware-settings';
import { PracticeScalePort } from './practice-scale';
import { getWebSerial, type SerialPortLike, TorreySerialController } from './torrey-serial';

export type ScaleMode = 'off' | 'connecting' | 'live' | 'practice';
/** silent: connected, but it stopped answering, so the last weight can no longer be trusted. */
export type ScaleState = 'ok' | 'waiting' | 'silent' | 'negative' | 'overload';

export interface ScaleFrameLog {
  id: number;
  atMs: number;
  text: string;
  understood: boolean;
}

export interface ScaleApi {
  mode: ScaleMode;
  state: ScaleState;
  /** What to charge: the reading minus the tray, or null when there is no weight to trust. */
  netMilli: number | null;
  stable: boolean;
  tareMilli: number;
  error: string | null;
  trying: ScaleLink | null;
  frames: ScaleFrameLog[];
  supported: boolean;
  connect: (manual?: ScaleLink) => Promise<void>;
  disconnect: () => Promise<void>;
  startPractice: () => Promise<void>;
  putPracticeWeight: (kg: number) => void;
  tare: () => void;
  clearTare: () => void;
}

const SILENT_AFTER_MS = 2500;

export function useScale(
  listening: boolean,
  settings: HardwareSettings,
  updateSettings: (patch: Partial<HardwareSettings>) => void,
): ScaleApi {
  const [mode, setMode] = useState<ScaleMode>('off');
  const [state, setState] = useState<ScaleState>('waiting');
  const [grossMilli, setGrossMilli] = useState<number>(0);
  const [stable, setStable] = useState(false);
  const [tareMilli, setTareMilli] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [trying, setTrying] = useState<ScaleLink | null>(null);
  const [frames, setFrames] = useState<ScaleFrameLog[]>([]);

  const [controller] = useState(() => new TorreySerialController());
  const [practice] = useState(() => new PracticeScalePort());
  const tracker = useRef(createScaleStabilityTracker(2, 2));
  const reader = useRef(createScaleFrameReader());
  const lastFrameAt = useRef(0);
  const frameId = useRef(0);
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const forget = useCallback(() => {
    tracker.current.reset();
    reader.current.reset();
    setState('waiting');
    setGrossMilli(0);
    setStable(false);
  }, []);

  const callbacks = useMemo(
    () => ({
      onFrame: (raw: string) => {
        const parsed = reader.current.read(raw);
        frameId.current += 1;
        const entry = {
          id: frameId.current,
          atMs: Date.now(),
          text: raw,
          understood: parsed.kind !== 'noise',
        };
        setFrames((prev) => [entry, ...prev].slice(0, 12));
        if (parsed.kind === 'noise') return;
        lastFrameAt.current = Date.now();
        if (parsed.kind === 'weight') {
          const reading = tracker.current.push(parsed);
          setGrossMilli(reading.weightMilli);
          setStable(reading.stable);
          setState('ok');
        } else {
          tracker.current.reset();
          setGrossMilli(0);
          setStable(false);
          setState(parsed.kind);
        }
      },
      onDisconnect: () => {
        setMode('off');
        forget();
      },
      onError: setError,
    }),
    [forget],
  );

  const open = useCallback(
    async (port: SerialPortLike, nextMode: 'live' | 'practice', link?: ScaleLink) => {
      forget();
      setFrames([]);
      setTareMilli(0);
      let working: ScaleLink | null = link ?? null;
      if (link) await controller.connect(port, link.baudRate, link.protocol, callbacks);
      else working = await connectScaleAutomatically(controller, port, callbacks, setTrying);
      setTrying(null);
      if (!working) {
        setMode('off');
        setError(
          'El cable responde, pero la báscula no manda ningún peso. Revisa que esté prendida, que el cable entre bien en los dos lados y que no haya otro programa usándola.',
        );
        return;
      }
      lastFrameAt.current = Date.now();
      setMode(nextMode);
      if (nextMode === 'live') {
        updateSettings({
          scaleBaudRate: working.baudRate,
          scaleProtocol: working.protocol,
          scalePort: port.getInfo?.() ?? {},
        });
      }
      return working.protocol;
    },
    [callbacks, controller, forget, updateSettings],
  );

  const [protocol, setProtocol] = useState<ScaleProtocol>(settings.scaleProtocol);
  const run = useCallback(
    async (getPort: () => Promise<SerialPortLike>, next: 'live' | 'practice', link?: ScaleLink) => {
      setError(null);
      setMode('connecting');
      try {
        const used = await open(await getPort(), next, link);
        if (used) setProtocol(used);
      } catch (err) {
        await controller.disconnect();
        setTrying(null);
        setMode('off');
        const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
        if (/NotFoundError|No port selected/i.test(msg)) return;
        setError(
          /Failed to open|InvalidStateError|NetworkError/i.test(msg)
            ? 'No se pudo abrir el puerto. Cierra otros programas que usen la báscula, desconecta el cable y vuelve a conectarlo.'
            : `No se pudo conectar la báscula (${msg}).`,
        );
      }
    },
    [controller, open],
  );

  const connect = useCallback(
    async (manual?: ScaleLink) => {
      const serial = getWebSerial();
      if (!serial) {
        setError(
          'Esta ventana no puede usar puertos USB. Abre el programa instalado, o Chrome o Edge.',
        );
        return;
      }
      await run(() => serial.requestPort(), 'live', manual);
    },
    [run],
  );

  const disconnect = useCallback(async () => {
    await controller.disconnect();
    if (mode === 'live') updateSettings({ scalePort: null });
    setMode('off');
    setTareMilli(0);
    forget();
  }, [controller, forget, mode, updateSettings]);

  // Reconnect on its own: when the program opens and when the cable is plugged back in.
  useEffect(() => {
    const serial = getWebSerial();
    if (!serial) return;
    let cancelled = false;
    const reconnect = async () => {
      const { scalePort, scaleBaudRate, scaleProtocol } = settingsRef.current;
      if (!scalePort || controller.isConnected) return;
      const port = (await serial.getPorts()).find((p) => isSamePort(p, scalePort));
      if (!port || cancelled) return;
      await run(() => Promise.resolve(port), 'live', {
        baudRate: scaleBaudRate,
        protocol: scaleProtocol,
      });
    };
    const onPlugged = () => void reconnect().catch(() => undefined);
    onPlugged();
    serial.addEventListener?.('connect', onPlugged);
    return () => {
      cancelled = true;
      serial.removeEventListener?.('connect', onPlugged);
      void controller.disconnect();
    };
  }, [controller, run]);

  const connected = mode === 'live' || mode === 'practice';
  useEffect(() => {
    if (!connected) return;
    controller.setPolling(listening, protocol);
    if (!listening) {
      forget();
      // A tray left on from another screen would quietly take weight off every sale.
      setTareMilli(0);
      return;
    }
    lastFrameAt.current = Date.now();
    const watchdog = setInterval(() => {
      if (Date.now() - lastFrameAt.current < SILENT_AFTER_MS) return;
      tracker.current.reset();
      setGrossMilli(0);
      setStable(false);
      setState('silent');
    }, 500);
    return () => clearInterval(watchdog);
  }, [connected, listening, protocol, controller, forget]);

  return {
    mode,
    state,
    netMilli: connected && state === 'ok' ? applyContainerTare(grossMilli, tareMilli) : null,
    stable: stable && state === 'ok',
    tareMilli,
    error,
    trying,
    frames,
    supported: getWebSerial() !== null,
    connect,
    disconnect,
    startPractice: () => run(() => Promise.resolve(practice), 'practice'),
    putPracticeWeight: (kg) => practice.put(kg),
    tare: () => setTareMilli(grossMilli),
    clearTare: () => setTareMilli(0),
  };
}
