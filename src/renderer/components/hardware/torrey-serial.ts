import {
  extractSerialFrames,
  getScalePollCommand,
  type ScaleProtocol,
} from '../../../domain/hardware';

export interface SerialOpenOptions {
  baudRate: number;
  dataBits?: 7 | 8;
  stopBits?: 1 | 2;
  parity?: 'none' | 'even' | 'odd';
  flowControl?: 'none' | 'hardware';
}

export interface SerialPortLike {
  open(options: SerialOpenOptions): Promise<void>;
  close(): Promise<void>;
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
  getInfo?(): { usbVendorId?: number; usbProductId?: number };
}

interface NavigatorSerialLike {
  getPorts(): Promise<SerialPortLike[]>;
  requestPort(options?: { filters?: { usbVendorId?: number; usbProductId?: number }[] }): Promise<SerialPortLike>;
}

export function getWebSerial(): NavigatorSerialLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { serial?: NavigatorSerialLike };
  return nav.serial ?? null;
}

export function isWebSerialSupported(): boolean {
  return getWebSerial() !== null;
}

export interface SerialCallbacks {
  onFrame: (rawFrame: string) => void;
  onDisconnect: (reason?: string) => void;
  onError: (message: string) => void;
}

/**
 * Manages a live RS-232 / USB-Serial connection to a Torrey PCR (or Rhino / CAS) scale.
 * - Uses 9600 8N1 by default (standard for Torrey PCR-20 / PCR-40 / L-PCR / L-EQ).
 * - Polls with ASCII 'P' (0x50) only when `pollingEnabled` is true (Vender, Compras, Merma).
 * - Reassembles fragmented USB-serial chunks safely before emitting complete lines.
 */
export class TorreySerialController {
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private closing = false;
  private protocol: ScaleProtocol = 'TORREY_PCR';
  private pollingEnabled = false;
  private writing = false;

  get isConnected(): boolean {
    return this.port !== null && !this.closing;
  }

  async connect(
    port: SerialPortLike,
    baudRate: number,
    protocol: ScaleProtocol,
    callbacks: SerialCallbacks,
  ): Promise<void> {
    await this.disconnect();
    this.closing = false;
    this.protocol = protocol;
    await port.open({
      baudRate,
      dataBits: 8,
      stopBits: 1,
      parity: 'none',
      flowControl: 'none',
    });
    this.port = port;
    this.writer = port.writable ? port.writable.getWriter() : null;
    this.syncPollingTimer();
    void this.readLoop(port, callbacks);
  }

  setPolling(enabled: boolean, protocol: ScaleProtocol): void {
    this.pollingEnabled = enabled;
    this.protocol = protocol;
    this.syncPollingTimer();
  }

  async pollOnce(): Promise<void> {
    if (!this.writer || this.closing || this.writing) return;
    const cmd = getScalePollCommand(this.protocol);
    if (!cmd) return;
    this.writing = true;
    try {
      await this.writer.write(cmd);
    } catch {
      // Read loop handles port disconnection cleanly
    } finally {
      this.writing = false;
    }
  }

  async disconnect(): Promise<void> {
    this.closing = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    try {
      await this.reader?.cancel();
    } catch {
      // Ignore cancel errors during teardown
    }
    try {
      this.reader?.releaseLock();
    } catch {
      // Ignore lock release errors
    }
    this.reader = null;

    try {
      this.writer?.releaseLock();
    } catch {
      // Ignore writer release errors
    }
    this.writer = null;

    const currentPort = this.port;
    this.port = null;
    if (currentPort) {
      try {
        await currentPort.close();
      } catch {
        // Port may already be closed physically
      }
    }
  }

  private syncPollingTimer(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (!this.port || this.closing || !this.pollingEnabled) return;
    if (!getScalePollCommand(this.protocol)) return;

    // Immediate initial read + 250ms cadence (4 readings/sec: responsive without flooding Torrey PCR)
    void this.pollOnce();
    this.pollTimer = setInterval(() => {
      void this.pollOnce();
    }, 250);
  }

  private async readLoop(port: SerialPortLike, callbacks: SerialCallbacks): Promise<void> {
    if (!port.readable) {
      callbacks.onError('El puerto serie no tiene canal de lectura.');
      await this.disconnect();
      callbacks.onDisconnect();
      return;
    }
    const decoder = new TextDecoder('ascii');
    let carry = '';
    const reader = port.readable.getReader();
    this.reader = reader;

    try {
      while (!this.closing) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        const text = decoder.decode(value, { stream: true });
        const { frames, remainder } = extractSerialFrames(carry, text);
        carry = remainder;
        for (const frame of frames) {
          callbacks.onFrame(frame);
        }
      }
    } catch (err) {
      if (!this.closing) {
        const msg = err instanceof Error ? err.message : String(err);
        callbacks.onError(`Se perdió la conexión con la báscula (${msg}).`);
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Already released
      }
      if (!this.closing) {
        await this.disconnect();
        callbacks.onDisconnect('Báscula desconectada');
      }
    }
  }
}
