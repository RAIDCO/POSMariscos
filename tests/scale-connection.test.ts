import { describe, expect, it } from 'vitest';
import { looksLikeWeightFrame, parseScaleAsciiFrame } from '../src/domain/hardware';
import { connectScaleAutomatically } from '../src/renderer/components/hardware/detect-scale';
import { PracticeScalePort } from '../src/renderer/components/hardware/practice-scale';
import {
  type SerialOpenOptions,
  type SerialPortLike,
  TorreySerialController,
} from '../src/renderer/components/hardware/torrey-serial';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A scale that talks on its own at one speed and sends garbage at any other. */
class TalkingScale implements SerialPortLike {
  readable: ReadableStream<Uint8Array> | null = null;
  writable: WritableStream<Uint8Array> | null = null;
  opened = 0;
  closed = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private out: ReadableStreamDefaultController<Uint8Array> | undefined;
  constructor(
    private readonly baud: number,
    private readonly text: string,
  ) {}
  open({ baudRate }: SerialOpenOptions): Promise<void> {
    this.opened += 1;
    this.readable = new ReadableStream({ start: (c) => void (this.out = c) });
    this.writable = new WritableStream({});
    const bytes =
      baudRate === this.baud
        ? new TextEncoder().encode(this.text)
        : new Uint8Array([0xf8, 0x31, 0x9c, 0x80, 0x32, 0xfe, 0x0d]);
    this.timer = setInterval(() => this.out?.enqueue(bytes), 200);
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.closed += 1;
    clearInterval(this.timer);
    this.out = undefined;
    return Promise.resolve();
  }
  unplug(): void {
    clearInterval(this.timer);
    this.out?.error(new Error('The device has been lost.'));
  }
}

// These wait for real timeouts, so they run side by side.
describe.concurrent('Connecting a scale without knowing its settings', () => {
  function listen() {
    const controller = new TorreySerialController();
    const heard = {
      frames: [] as string[],
      errors: [] as string[],
      disconnects: 0,
    };
    return {
      controller,
      heard,
      callbacks: {
        onFrame: (f: string) => void heard.frames.push(f),
        onError: (m: string) => void heard.errors.push(m),
        onDisconnect: () => void (heard.disconnects += 1),
      },
    };
  }

  it('finds a scale that answers "P" and reads what is on it (same path as practice mode)', async () => {
    const scale = new PracticeScalePort();
    const { controller, heard, callbacks } = listen();
    expect(await connectScaleAutomatically(controller, scale, callbacks)).toEqual({
      baudRate: 115200,
      protocol: 'TORREY_PCR',
    });
    scale.put(1.25);
    await sleep(1300);
    expect(parseScaleAsciiFrame(heard.frames.at(-1)!)?.weightMilli).toBe(1250);
    scale.put(-0.02);
    await sleep(1300);
    // Below zero is never offered as a weight to charge.
    expect(parseScaleAsciiFrame(heard.frames.at(-1)!)).toBeNull();
    await controller.disconnect();
  });

  it('finds a scale that talks on its own at another speed, ignoring the garbage before', async () => {
    const scale = new TalkingScale(4800, 'ST,GS,+  2.340kg\r\n');
    const { controller, heard, callbacks } = listen();
    expect(await connectScaleAutomatically(controller, scale, callbacks)).toEqual({
      baudRate: 4800,
      protocol: 'TORREY_CONTINUOUS',
    });
    expect(heard.frames.at(-1)).toBe('ST,GS,+  2.340kg');
    expect(heard.disconnects).toBe(0);
    await controller.disconnect();
  });

  it('reads scales that never send a line ending', async () => {
    const { controller, heard, callbacks } = listen();
    const link = await connectScaleAutomatically(
      controller,
      new TalkingScale(9600, '  0.750 kg'),
      callbacks,
    );
    expect(link?.baudRate).toBe(9600);
    expect(heard.frames.at(-1)).toBe('0.750 kg');
    await controller.disconnect();
  });

  it('says so and frees the port when nothing answers', async () => {
    const mute = new TalkingScale(-1, '');
    const { controller, callbacks } = listen();
    expect(await connectScaleAutomatically(controller, mute, callbacks)).toBeNull();
    expect(controller.isConnected).toBe(false);
    expect(mute.closed).toBe(mute.opened);
  }, 10_000);

  it('reports an unplugged cable once', async () => {
    const scale = new TalkingScale(9600, '  0.750 kg\r');
    const { controller, heard, callbacks } = listen();
    await connectScaleAutomatically(controller, scale, callbacks);
    scale.unplug();
    await sleep(20);
    expect(heard.errors).toHaveLength(1);
    expect(heard.disconnects).toBe(1);
    expect(controller.isConnected).toBe(false);
  });

  it('accepts only text that can be nothing but a weight', () => {
    for (const ok of ['1.250 kg', 'ST,GS,+  1.250kg', '0.000', '- 0.020 kg', '2.2046 lb']) {
      expect(looksLikeWeightFrame(ok), ok).toBe(true);
    }
    for (const bad of ['ø1œ€2þ', '12', 'ERR 3', '', '1.2.3'])
      expect(looksLikeWeightFrame(bad), bad).toBe(false);
  });
});
