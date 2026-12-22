import type { SerialOpenOptions, SerialPortLike } from './torrey-serial';

/** A real scale wobbles for a moment after something lands on it. */
const SETTLE_MS = 700;

/**
 * A pretend Torrey on a pretend cable. It answers "P" at 9600 like the real one should, in split
 * chunks, so practising goes through the same code that will read the real scale.
 */
export class PracticeScalePort implements SerialPortLike {
  readable: ReadableStream<Uint8Array> | null = null;
  writable: WritableStream<Uint8Array> | null = null;
  private output: ReadableStreamDefaultController<Uint8Array> | null = null;
  private targetKg = 0;
  private fromKg = 0;
  private changedAt = 0;

  /** Below zero means "somebody forgot to press ZERO"; above 40 kg it is overloaded. */
  put(kg: number): void {
    this.fromKg = this.currentKg();
    this.targetKg = kg;
    this.changedAt = Date.now();
  }

  open(options: SerialOpenOptions): Promise<void> {
    this.readable = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.output = controller;
      },
    });
    this.writable = new WritableStream<Uint8Array>({
      write: (bytes) => {
        if (options.baudRate === 9600 && bytes.includes(0x50)) this.answer();
      },
    });
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.output = null;
    this.readable = null;
    this.writable = null;
    return Promise.resolve();
  }

  private currentKg(): number {
    const progress = Math.min(1, (Date.now() - this.changedAt) / SETTLE_MS);
    if (progress >= 1) return this.targetKg;
    const wobble = Math.sin(progress * 18) * 0.04 * (1 - progress);
    return this.fromKg + (this.targetKg - this.fromKg) * progress + wobble;
  }

  private answer(): void {
    const kg = this.currentKg();
    const text =
      this.targetKg > 40
        ? '------\r\n'
        : `${kg < -0.0005 ? '-' : ' '}${Math.abs(kg).toFixed(3).padStart(7)} kg\r\n`;
    const bytes = new TextEncoder().encode(text);
    this.output?.enqueue(bytes.slice(0, 5));
    this.output?.enqueue(bytes.slice(5));
  }
}
