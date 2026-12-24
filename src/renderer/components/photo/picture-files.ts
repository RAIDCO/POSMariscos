import { cropSquare, type Framing } from './crop';

/** Sharp on the biggest place it shows, and about 20 KB, so a full store of photos stays light. */
const SAVED_PX = 400;
/** Phone photos are huge; working on a smaller copy keeps the dragging smooth. */
const WORKING_PX = 1600;

export function drawFramed(
  target: HTMLCanvasElement,
  source: HTMLCanvasElement,
  framing: Framing,
): void {
  const ctx = target.getContext('2d');
  if (!ctx) return;
  const { left, top, size } = cropSquare(source.width, source.height, framing);
  ctx.fillStyle = '#ffffff'; // pictures with a transparent background
  ctx.fillRect(0, 0, target.width, target.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, left, top, size, size, 0, 0, target.width, target.height);
}

/** The picture that is saved: small, square and as text. */
export function framedPhoto(source: HTMLCanvasElement, framing: Framing): string {
  const canvas = document.createElement('canvas');
  canvas.width = SAVED_PX;
  canvas.height = SAVED_PX;
  drawFramed(canvas, source, framing);
  return canvas.toDataURL('image/webp', 0.82);
}

function copyOf(picture: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(1, WORKING_PX / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export const snapshot = (video: HTMLVideoElement): HTMLCanvasElement =>
  copyOf(video, video.videoWidth, video.videoHeight);

/** Fails when the file is not a picture this program can open. */
export async function openPicture(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return copyOf(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}
