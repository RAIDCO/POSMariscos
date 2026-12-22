import type { SerialPortInfoDto } from '../application/hardware-types';
import type { PosApi } from '../application/ipc-contract';
import { createPosRequests, type PosRequests } from '../application/rpc-client';

declare global {
  interface Window {
    posApi?: PosApi;
  }
}

/** The desktop app talks to its own process; the browser (npm run dev) goes through Vite. */
async function send(method: string, args: unknown[]): Promise<unknown> {
  if (typeof window !== 'undefined' && window.posApi) {
    const fn = window.posApi[method as keyof PosRequests] as (...a: unknown[]) => Promise<unknown>;
    return fn(...args);
  }
  const res = await fetch('/api/pos-rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method, args }),
  });
  const payload = (await res.json()) as {
    ok: boolean;
    data?: unknown;
    error?: string;
  };
  if (!payload.ok) throw new Error(payload.error ?? `RPC ${method} failed`);
  return payload.data;
}

export const posClient: PosApi = {
  ...createPosRequests(send),
  chooseSerialPort: async (portId: string) => {
    await window.posApi?.chooseSerialPort?.(portId);
  },
  onSerialPortPicker: (cb: (ports: SerialPortInfoDto[]) => void) =>
    window.posApi?.onSerialPortPicker?.(cb) ?? (() => {}),
};

/** True inside the installed app, where printers and the serial port picker exist. */
export const isDesktopApp = (): boolean => typeof window !== 'undefined' && Boolean(window.posApi);
