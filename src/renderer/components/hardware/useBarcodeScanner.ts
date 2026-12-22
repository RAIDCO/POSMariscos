import { useEffect, useRef } from 'react';
import { createScannerDetector, SCANNER_SETTLE_MS } from '../../../domain/scanner';

export interface ScanInfo {
  code: string;
  averageGapMs: number;
  suffix: 'enter' | 'tab' | 'none';
}

type Editable = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const isEditable = (el: EventTarget | null): el is Editable =>
  el instanceof HTMLInputElement ||
  el instanceof HTMLTextAreaElement ||
  el instanceof HTMLSelectElement;

/** React only notices a change made from outside when it goes through the native setter. */
function writeValue(el: Editable, value: string): void {
  if (el.value === value) return;
  const proto = Object.getPrototypeOf(el) as object;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(
    new Event(el instanceof HTMLSelectElement ? 'change' : 'input', {
      bubbles: true,
    }),
  );
}

/**
 * Listens for a USB or Bluetooth scanner on every screen, wherever the cursor is. If the scanner
 * typed over a text box (a price, a note), that box gets back what it had. A box marked with
 * `data-scan-field` is meant to hold a code, so it keeps the code and nothing else happens.
 */
export function useBarcodeScanner(enabled: boolean, onScan: (scan: ScanInfo) => void): void {
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;
    const detector = createScannerDetector();
    let field: { el: Editable; before: string } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (scan: ScanInfo) => {
      const target = field;
      field = null;
      if (target?.el.hasAttribute('data-scan-field')) {
        writeValue(target.el, scan.code);
        return;
      }
      if (target) writeValue(target.el, target.before);
      onScanRef.current(scan);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (timer) clearTimeout(timer);
      const event = detector.push({
        key: e.key,
        atMs: e.timeStamp,
        repeat: e.repeat,
        modified: e.ctrlKey || e.altKey || e.metaKey,
      });
      if (event.kind === 'started') {
        field = isEditable(e.target) ? { el: e.target, before: e.target.value } : null;
      }
      if (event.kind === 'scan') {
        // The scanner's Enter must not press a button or send the form that happens to be open.
        e.preventDefault();
        e.stopImmediatePropagation();
        finish(event);
        return;
      }
      timer = setTimeout(() => {
        const late = detector.flush();
        if (late.kind === 'scan') finish(late);
      }, SCANNER_SETTLE_MS);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [enabled]);
}
