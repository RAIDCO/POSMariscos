import {
  extractSerialFrames,
  getScalePollCommand,
  looksLikeWeightFrame,
  type ScaleProtocol,
} from '../../../domain/hardware';

export interface SerialOpenOptions {
  baudRate: number;
  dataBits?: 7 | 8;
  stopBits?: 1 | 2;
  parity?: 'none' | 'even' | 'odd';
  flowControl?: 'none' | 'hardware';
}

export interface SerialPortIds {
  usbVendorId?: number;
  usbProductId?: number;
}

export interface SerialPortLike {
  open(options: SerialOpenOptions): Promise<void>;
  close(): Promise<void>;
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
  getInfo?(): SerialPortIds;
  setSignals?(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
}

interface NavigatorSerialLike {
  getPorts(): Promise<SerialPortLike[]>;
  requestPort(options?: { filters?: SerialPortIds[] }): Promise<SerialPortLike>;
  addEventListener?(type: 'connect', listener: () => void): void;
  removeEventListener?(type: 'connect', listener: () => void): void;
}

export function getWebSerial(): NavigatorSerialLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { serial?: NavigatorSerialLike };
  return nav.serial ?? null;
}

export interface SerialCallbacks {
  onFrame: (rawFrame: string) => void;
  onDisconnect: (reason?: string) => void;
  onError: (message: string) => void;
}

const POLL_EVERY_MS = 250;
/** Some scales send the weight without a line ending; after this pause the text is complete. */
const UNTERMINATED_FRAME_MS = 120;

/**
 * Live RS-232 / USB-serial connection to a scale.
 * - Asks for the weight only while polling is on (screens where something is weighed).
 * - Puts split chunks back together before handing over a complete reading.
 * - Every connection has its own number, so a late event of a closed one cannot touch the next.
 */
export class TorreySerialController {
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private session = 0;
  private protocol: ScaleProtocol = 'TORREY_PCR';
  private pollingEnabled = false;
  private writing = false;

  get isConnected(): boolean {
    return this.port !== null;
  }

  async connect(
    port: SerialPortLike,
    baudRate: number,
    protocol: ScaleProtocol,
    callbacks: SerialCallbacks,
  ): Promise<void> {
    await this.disconnect();
    const session = this.session;
    await port.open({
      baudRate,
      dataBits: 8,
      stopBits: 1,
      parity: 'none',
      flowControl: 'none',
    });
    if (session !== this.session) {
      await port.close().catch(() => undefined);
      return;
    }
    // A scale with its own USB port may stay quiet until the computer says it is listening.
    await port
      .setSignals?.({ dataTerminalReady: true, requestToSend: true })
      .catch(() => undefined);
    if (session !== this.session) {
      await port.close().catch(() => undefined);
      return;
    }
    this.port = port;
    this.protocol = protocol;
    this.writer = port.writable ? port.writable.getWriter() : null;
    this.syncPollingTimer();
    void this.readLoop(port, callbacks, session);
  }

  setPolling(enabled: boolean, protocol: ScaleProtocol): void {
    this.pollingEnabled = enabled;
    this.protocol = protocol;
    this.syncPollingTimer();
  }

  async pollOnce(): Promise<void> {
    const writer = this.writer;
    const command = getScalePollCommand(this.protocol);
    if (!writer || !command || this.writing) return;
    this.writing = true;
    try {
      await writer.write(command);
    } catch {
      // The read loop notices an unplugged cable and reports it.
    } finally {
      this.stopWriting();
    }
  }

  async disconnect(): Promise<void> {
    this.session += 1;
    if (this.pollTimer) clearInterval(this.pollTimer);
    const { port, reader, writer } = this;
    this.pollTimer = null;
    this.port = null;
    this.reader = null;
    this.writer = null;

    await reader?.cancel().catch(() => undefined);
    release(reader);
    release(writer);
    // Fails when the cable is already out, which leaves nothing to close.
    await port?.close().catch(() => undefined);
  }

  private stopWriting(): void {
    this.writing = false;
  }

  private syncPollingTimer(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
    if (!this.port || !this.pollingEnabled || !getScalePollCommand(this.protocol)) return;
    void this.pollOnce();
    this.pollTimer = setInterval(() => void this.pollOnce(), POLL_EVERY_MS);
  }

  private async readLoop(
    port: SerialPortLike,
    callbacks: SerialCallbacks,
    session: number,
  ): Promise<void> {
    const isCurrent = () => session === this.session;
    if (!port.readable) {
      callbacks.onError('El puerto de la báscula no se puede leer.');
      await this.disconnect();
      callbacks.onDisconnect();
      return;
    }
    const decoder = new TextDecoder('ascii');
    const reader = port.readable.getReader();
    this.reader = reader;
    let carry = '';
    let idleTimer: ReturnType<typeof setTimeout> | undefined;

    try {
      while (isCurrent()) {
        const { value, done } = await reader.read();
        if (done) break;
        clearTimeout(idleTimer);
        const { frames, remainder } = extractSerialFrames(
          carry,
          decoder.decode(value, { stream: true }),
        );
        carry = remainder;
        for (const frame of frames) if (isCurrent()) callbacks.onFrame(frame);
        idleTimer = setTimeout(() => {
          if (!isCurrent() || !looksLikeWeightFrame(carry)) return;
          const frame = carry.trim();
          carry = '';
          callbacks.onFrame(frame);
        }, UNTERMINATED_FRAME_MS);
      }
    } catch (err) {
      if (isCurrent()) {
        const msg = err instanceof Error ? err.message : String(err);
        callbacks.onError(`Se perdió la conexión con la báscula (${msg}).`);
      }
    } finally {
      clearTimeout(idleTimer);
      release(reader);
      if (isCurrent()) {
        await this.disconnect();
        callbacks.onDisconnect('Báscula desconectada');
      }
    }
  }
}

function release(lock: { releaseLock(): void } | null): void {
  try {
    lock?.releaseLock();
  } catch {
    // Already released.
  }
}
