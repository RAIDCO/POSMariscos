import React from 'react';
import { Camera } from 'lucide-react';
import { Button, Field } from '../ui/controls';
import { ModalActions } from '../ui/Modal';
import { snapshot } from './picture-files';
import { useCamera } from './useCamera';

/** Live picture. It moves like a mirror, but what is taken reads the right way round. */
export function CameraView({
  onTaken,
  onUpload,
  onCancel,
}: {
  onTaken: (picture: HTMLCanvasElement) => void;
  onUpload: () => void;
  onCancel: () => void;
}): React.JSX.Element {
  const { videoRef, state, cameras, cameraId, choose, retry, mirrored } = useCamera();
  const live = state.kind === 'live';

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (live && videoRef.current) onTaken(snapshot(videoRef.current));
      }}
    >
      <div className="relative mx-auto grid aspect-square w-full max-w-[400px] place-items-center overflow-hidden rounded-2xl bg-fondo">
        <video
          ref={videoRef}
          muted
          playsInline
          className={`h-full w-full object-cover ${mirrored ? '-scale-x-100' : ''} ${live ? '' : 'invisible'}`}
        />
        {!live && (
          <p className="absolute inset-0 grid place-items-center px-8 text-center font-bold text-white">
            {state.kind === 'starting' ? 'Prendiendo la cámara…' : state.reason}
          </p>
        )}
      </div>

      {live && (
        <p className="mt-3 text-center text-sm text-ink-muted">
          Pon el producto cerca, con luz de frente. Después lo puedes acercar más.
        </p>
      )}
      {cameras.length > 1 && (
        <Field label="Cámara" className="mx-auto mt-3 max-w-[400px]">
          <select
            value={cameraId}
            onChange={(e) => choose(e.target.value)}
            className="field-control"
          >
            {!cameras.some((c) => c.deviceId === cameraId) && (
              <option value="">La de siempre</option>
            )}
            {cameras.map((c, i) => (
              <option key={c.deviceId} value={c.deviceId}>
                {c.label || `Cámara ${i + 1}`}
              </option>
            ))}
          </select>
        </Field>
      )}

      <ModalActions>
        <Button variant="ghost" size="lg" onClick={onCancel}>
          Cancelar
        </Button>
        {state.kind === 'failed' ? (
          <>
            <Button size="lg" onClick={retry}>
              Volver a intentar
            </Button>
            <Button variant="primary" size="lg" onClick={onUpload}>
              Subir una foto
            </Button>
          </>
        ) : (
          <Button type="submit" variant="primary" size="lg" autoFocus disabled={!live}>
            <Camera className="h-5 w-5" />
            Tomar foto
          </Button>
        )}
      </ModalActions>
    </form>
  );
}
