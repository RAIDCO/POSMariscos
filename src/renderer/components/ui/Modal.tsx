import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`max-h-[92vh] w-full overflow-y-auto ${maxWidthClass} rounded-2xl bg-surface text-ink shadow-[0_24px_60px_-12px_rgba(16,36,58,0.35)]`}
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
    </div>
  );
}

export function ModalActions({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="mt-5 flex flex-wrap justify-end gap-2">{children}</div>;
}
