import {
  looksLikeWeightFrame,
  SCALE_BAUD_RATES,
  type ScaleProtocol,
} from '../../../domain/hardware';
import type { SerialCallbacks, SerialPortLike, TorreySerialController } from './torrey-serial';

export interface ScaleLink {
  baudRate: number;
  protocol: ScaleProtocol;
}

const LISTEN_MS = 450;
const ASK_MS = 900;

/**
 * Finds out how a scale talks, so nobody has to know what a baud rate is. At each speed it first
 * listens (scales that send the weight on their own) and then asks with "P" (Torrey PCR).
 * Leaves the connection open and returns how it worked, or null if the scale never answered.
 */
export async function connectScaleAutomatically(
  controller: TorreySerialController,
  port: SerialPortLike,
  callbacks: SerialCallbacks,
  onTry?: (link: ScaleLink) => void,
): Promise<ScaleLink | null> {
  for (const baudRate of SCALE_BAUD_RATES) {
    let answered: (() => void) | null = null;
    let heard = false;
    const waitForWeight = (ms: number) =>
      new Promise<boolean>((resolve) => {
        if (heard) return resolve(true);
        const timer = setTimeout(() => resolve(false), ms);
        answered = () => {
          clearTimeout(timer);
          resolve(true);
        };
      });

    onTry?.({ baudRate, protocol: 'TORREY_CONTINUOUS' });
    controller.setPolling(false, 'TORREY_CONTINUOUS');
    await controller.connect(port, baudRate, 'TORREY_CONTINUOUS', {
      ...callbacks,
      onFrame: (frame) => {
        callbacks.onFrame(frame);
        if (!looksLikeWeightFrame(frame)) return;
        heard = true;
        answered?.();
      },
    });
    if (await waitForWeight(LISTEN_MS)) return { baudRate, protocol: 'TORREY_CONTINUOUS' };

    onTry?.({ baudRate, protocol: 'TORREY_PCR' });
    controller.setPolling(true, 'TORREY_PCR');
    if (await waitForWeight(ASK_MS)) return { baudRate, protocol: 'TORREY_PCR' };
  }
  await controller.disconnect();
  return null;
}
