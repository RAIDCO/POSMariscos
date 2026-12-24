/** Which square of a picture is kept. The center goes from 0 to 1 across the picture. */
export interface Framing {
  zoom: number;
  x: number;
  y: number;
}

export const WHOLE: Framing = { zoom: 1, x: 0.5, y: 0.5 };
export const MAX_ZOOM = 4;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The square in the picture's own pixels, never reaching outside of it. */
export function cropSquare(
  width: number,
  height: number,
  { zoom, x, y }: Framing,
): { left: number; top: number; size: number } {
  const size = Math.min(width, height) / clamp(zoom, 1, MAX_ZOOM);
  return {
    left: clamp(x * width - size / 2, 0, width - size),
    top: clamp(y * height - size / 2, 0, height - size),
    size,
  };
}

/** Moves the picture under the frame; dx and dy are fractions of the frame, as the finger went. */
export function dragFraming(
  width: number,
  height: number,
  framing: Framing,
  dx: number,
  dy: number,
): Framing {
  const { left, top, size } = cropSquare(width, height, framing);
  const moved = cropSquare(width, height, {
    zoom: framing.zoom,
    x: (left + size / 2 - dx * size) / width,
    y: (top + size / 2 - dy * size) / height,
  });
  return {
    zoom: framing.zoom,
    x: (moved.left + size / 2) / width,
    y: (moved.top + size / 2) / height,
  };
}
