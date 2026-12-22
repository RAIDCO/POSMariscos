/**
 * Tells a barcode scanner from a person typing. USB and Bluetooth scanners act as keyboards: they
 * "type" the digits a few milliseconds apart and usually finish with Enter or Tab.
 */
export interface ScannerKey {
  key: string;
  /** Milliseconds from any fixed starting point. */
  atMs: number;
  /** True while a key is held down; a scanner never does that. */
  repeat?: boolean | undefined;
  /** Ctrl, Alt or Meta is pressed, so it is a shortcut. */
  modified?: boolean | undefined;
}

export type ScannerEvent =
  | { kind: 'idle' }
  /** First character that could be the start of a scan. */
  | { kind: 'started' }
  | { kind: 'typing' }
  | {
      kind: 'scan';
      code: string;
      suffix: 'enter' | 'tab' | 'none';
      averageGapMs: number;
    };

export interface ScannerDetector {
  push(input: ScannerKey): ScannerEvent;
  /** Call after a pause: accepts scanners that are set up to send no Enter at the end. */
  flush(): ScannerEvent;
}

/** A fast typist leaves 80 ms or more between keys; slow Bluetooth scanners stay under 50 ms. */
const MAX_GAP_MS = 50;
const MAX_SUFFIX_GAP_MS = 150;
const MIN_LENGTH = 4;
/** Without a final Enter, only something this long and this fast is surely a scanner. */
const MIN_LENGTH_WITHOUT_SUFFIX = 8;
const MAX_AVERAGE_GAP_WITHOUT_SUFFIX = 30;

export const SCANNER_SETTLE_MS = 180;

export function createScannerDetector(): ScannerDetector {
  let buffer = '';
  let firstAt = 0;
  let lastAt = 0;

  const averageGap = () => (buffer.length > 1 ? (lastAt - firstAt) / (buffer.length - 1) : 0);
  const finish = (suffix: 'enter' | 'tab' | 'none'): ScannerEvent => {
    const event: ScannerEvent = {
      kind: 'scan',
      code: buffer.trim(),
      suffix,
      averageGapMs: averageGap(),
    };
    buffer = '';
    return event;
  };

  return {
    push({ key, atMs, repeat = false, modified = false }) {
      if (repeat || modified) {
        buffer = '';
        return { kind: 'idle' };
      }
      if (key === 'Enter' || key === 'Tab') {
        if (buffer.length >= MIN_LENGTH && atMs - lastAt <= MAX_SUFFIX_GAP_MS) {
          return finish(key === 'Enter' ? 'enter' : 'tab');
        }
        buffer = '';
        return { kind: 'idle' };
      }
      // Shift arrives between characters of codes with capital letters; it is not a character.
      if (key.length !== 1) return { kind: buffer ? 'typing' : 'idle' };

      if (buffer && atMs - lastAt <= MAX_GAP_MS) {
        buffer += key;
        lastAt = atMs;
        return { kind: 'typing' };
      }
      buffer = key;
      firstAt = atMs;
      lastAt = atMs;
      return { kind: 'started' };
    },
    flush() {
      if (
        buffer.length >= MIN_LENGTH_WITHOUT_SUFFIX &&
        averageGap() <= MAX_AVERAGE_GAP_WITHOUT_SUFFIX
      ) {
        return finish('none');
      }
      buffer = '';
      return { kind: 'idle' };
    },
  };
}
