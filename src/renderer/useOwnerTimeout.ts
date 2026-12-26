import { useEffect, useRef } from 'react';

const IDLE_MS = 10 * 60_000;

/** The owner forgot to leave: after ten minutes without touching anything, the door closes. */
export function useOwnerTimeout(inside: boolean, onLeave: () => void): void {
  const leaveRef = useRef(onLeave);
  useEffect(() => {
    leaveRef.current = onLeave;
  }, [onLeave]);

  useEffect(() => {
    if (!inside) return;
    let timer = setTimeout(() => leaveRef.current(), IDLE_MS);
    const again = () => {
      clearTimeout(timer);
      timer = setTimeout(() => leaveRef.current(), IDLE_MS);
    };
    window.addEventListener('pointerdown', again, true);
    window.addEventListener('keydown', again, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', again, true);
      window.removeEventListener('keydown', again, true);
    };
  }, [inside]);
}
