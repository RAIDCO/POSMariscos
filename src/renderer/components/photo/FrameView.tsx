import React, { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '../ui/controls';
import { ModalActions } from '../ui/Modal';
import { dragFraming, MAX_ZOOM, WHOLE } from './crop';
import { drawFramed, framedPhoto } from './picture-files';

/** Drag to move, slide to bring closer. What is inside the square is what gets saved. */
export function FrameView({
  picture,
  againLabel,
  onAgain,
  onDone,
}: {
  picture: HTMLCanvasElement;
  againLabel: string;
  onAgain: () => void;
  onDone: (photo: string) => void;
}): React.JSX.Element {
  const [framing, setFraming] = useState(WHOLE);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (canvasRef.current) drawFramed(canvasRef.current, picture, framing);
  }, [picture, framing]);

  const zoomTo = (zoom: number) =>
    setFraming((prev) => ({ ...prev, zoom: Math.min(MAX_ZOOM, Math.max(1, zoom)) }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDone(framedPhoto(picture, framing));
      }}
    >
      <canvas
        ref={canvasRef}
        width={640}
        height={640}
        role="img"
        aria-label="Así va a quedar la foto"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const side = e.currentTarget.clientWidth;
          const [dx, dy] = [e.movementX / side, e.movementY / side];
          setFraming((prev) => dragFraming(picture.width, picture.height, prev, dx, dy));
        }}
        onWheel={(e) => zoomTo(framing.zoom - e.deltaY / 600)}
        className="mx-auto block aspect-square w-full max-w-[400px] cursor-grab touch-none rounded-2xl bg-hielo active:cursor-grabbing"
      />
      <label className="mx-auto mt-4 flex max-w-[400px] items-center gap-3 text-ink-muted">
        <ZoomOut className="h-5 w-5 shrink-0" />
        <input
          type="range"
          aria-label="Acercar"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={framing.zoom}
          onChange={(e) => zoomTo(Number(e.target.value))}
          className="h-11 w-full accent-pino"
        />
        <ZoomIn className="h-5 w-5 shrink-0" />
      </label>
      <p className="text-center text-sm text-ink-muted">Arrastra la foto para moverla.</p>

      <ModalActions>
        <Button size="lg" onClick={onAgain}>
          {againLabel}
        </Button>
        <Button type="submit" variant="primary" size="lg" autoFocus>
          Usar esta foto
        </Button>
      </ModalActions>
    </form>
  );
}
