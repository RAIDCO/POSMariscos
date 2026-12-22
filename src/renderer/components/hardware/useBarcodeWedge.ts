import { useEffect, useRef } from 'react';

/**
 * Global USB-HID Barcode Wedge Listener.
 * Detects rapid keystroke bursts (< 65ms inter-key gap) ending with Enter
 * even when no search input is focused, without interfering with normal typing.
 */
export function useBarcodeWedge(
  enabled: boolean,
  onScan: (barcode: string) => void,
): void {
  const bufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) return;

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }

      const now = performance.now();
      if (e.key === 'Enter') {
        if (bufferRef.current.length >= 4 && now - lastKeyTimeRef.current < 120) {
          e.preventDefault();
          const scanned = bufferRef.current;
          bufferRef.current = '';
          onScan(scanned);
        } else {
          bufferRef.current = '';
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        bufferRef.current = now - lastKeyTimeRef.current > 65 ? e.key : bufferRef.current + e.key;
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [enabled, onScan]);
}
