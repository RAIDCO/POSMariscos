import { useEffect, useRef } from 'react';

/** F2 search, F4 retail or wholesale, F9 charge. Off while a dialog is open. */
export function useSalesShortcuts(
  enabled: boolean,
  actions: { onSearch: () => void; onTogglePriceList: () => void; onCheckout: () => void },
): void {
  const ref = useRef(actions);
  useEffect(() => {
    ref.current = actions;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const action = {
        F2: ref.current.onSearch,
        F4: ref.current.onTogglePriceList,
        F9: ref.current.onCheckout,
      }[e.key];
      if (!action) return;
      e.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
