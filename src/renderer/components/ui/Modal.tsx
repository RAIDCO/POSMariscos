import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/** The open dialogs, the one on top last: Escape closes only that one. */
const stack: symbol[] = [];

interface ModalProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode | undefined;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string | undefined;
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-md',
}: ModalProps): React.JSX.Element {
  const titleId = useId();

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const me = Symbol('dialog');
    stack.push(me);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack.at(-1) === me) onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      stack.splice(stack.indexOf(me), 1);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Outside the page's own markup, so a dialog can be opened from inside a form.
  return createPortal(
    <div className="veil-enter fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`dialog-enter max-h-[92vh] w-full overflow-y-auto ${maxWidthClass} rounded-2xl bg-surface text-ink shadow-[0_24px_60px_-12px_rgba(6,42,56,0.35)]`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-extrabold leading-snug text-ink">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="-mt-1 -mr-2 rounded-lg p-2 text-ink-muted transition-colors hover:bg-sunk hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 pt-4 pb-5 sm:px-6 sm:pb-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function ModalActions({
  children,
  className = 'mt-5',
}: {
  children: React.ReactNode;
  className?: string | undefined;
}): React.JSX.Element {
  return <div className={`flex flex-wrap justify-end gap-2 ${className}`}>{children}</div>;
}
