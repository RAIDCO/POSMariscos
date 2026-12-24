import { useCallback, useEffect, useRef, useState } from 'react';

const CAMERA_KEY = 'mariscos.camara';

export type CameraState =
  { kind: 'starting' } | { kind: 'live' } | { kind: 'failed'; reason: string };

/** What to do about it, in the words of the shop. */
export function cameraProblem(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Windows no deja usar la cámara. Abre Configuración, Privacidad y seguridad, Cámara, y permite que la usen las aplicaciones de escritorio.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'Otro programa está usando la cámara. Ciérralo y vuelve a intentar.';
  }
  return 'No se encontró ninguna cámara. Conecta una, o sube una foto que ya tengas.';
}

/** The computer's camera, on only while the window that shows it is open. */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<CameraState>({ kind: 'starting' });
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState(() => localStorage.getItem(CAMERA_KEY) ?? '');
  const [attempt, setAttempt] = useState(0);
  const [mirrored, setMirrored] = useState(true);

  useEffect(() => {
    let closed = false;
    let stream: MediaStream | null = null;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());

    const start = async () => {
      setState({ kind: 'starting' });
      try {
        if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError');
        const size = { width: { ideal: 1280 }, height: { ideal: 720 } };
        // "ideal", so a camera that was unplugged gives way to whichever there is.
        const video = cameraId ? { ...size, deviceId: { ideal: cameraId } } : size;
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        if (closed) {
          stop();
          return;
        }
        const settings = stream.getVideoTracks()[0]?.getSettings();
        setMirrored(settings?.facingMode !== 'environment');
        const el = videoRef.current;
        if (el) {
          el.srcObject = stream;
          await el.play();
        }
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (closed) return;
        setCameras(devices.filter((d) => d.kind === 'videoinput'));
        setState({ kind: 'live' });
      } catch (err) {
        stop();
        if (!closed) setState({ kind: 'failed', reason: cameraProblem(err) });
      }
    };
    void start();
    return () => {
      closed = true;
      stop();
    };
  }, [cameraId, attempt]);

  const choose = useCallback((id: string) => {
    localStorage.setItem(CAMERA_KEY, id);
    setCameraId(id);
  }, []);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { videoRef, state, cameras, cameraId, choose, retry, mirrored };
}
