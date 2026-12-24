import React, { useEffect } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { NotifyAction } from '../layout/navigation-types';

export interface ToastMessage {
  msg: string;
  kind: 'success' | 'error';
  id: number;
  action?: NotifyAction | undefined;
}

/**
 * A short message in the corner, or on top of a narrow screen, where the buttons are at the bottom.
 * With something to undo it stays longer.
 */
export function Toast({
  toast,
  onClose,
}: {
  toast: ToastMessage | null;
  onClose: () => void;
}): React.JSX.Element {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, toast.kind === 'error' || toast.action ? 6500 : 3500);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  const failed = toast?.kind === 'error';
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 top-3 z-[60] flex justify-center md:inset-x-auto md:top-auto md:bottom-5 md:left-[124px]"
    >
      {toast && (
        <div
          key={toast.id}
          role={failed ? 'alert' : 'status'}
          className={`toast-enter flex max-w-md items-center gap-2.5 rounded-xl px-4 py-3 font-bold text-white shadow-[0_12px_32px_-8px_rgba(6,42,56,0.35)] ${
            failed ? 'bg-chile' : 'bg-ink'
          }`}
        >
          {failed ? (
            <AlertCircle className="h-5 w-5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-limon-wash" />
          )}
          <span className="break-words">{toast.msg}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.run();
                onClose();
              }}
              className="pointer-events-auto -my-1 -mr-1.5 ml-1 min-h-[44px] shrink-0 rounded-lg bg-white px-4 text-ink hover:bg-pino-wash"
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
