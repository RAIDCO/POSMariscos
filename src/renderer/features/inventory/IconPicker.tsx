import React from 'react';
import {
  PRODUCT_ICONS,
  type ProductIconId,
  resolveProductIcon,
} from '../../../domain/product-icons';
import { ProductArt } from '../../components/art/ProductArt';
import { Button } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';

export function IconPicker({
  name,
  value,
  onChange,
  onClose,
}: {
  name: string;
  /** null follows the name. */
  value: string | null;
  onChange: (icon: ProductIconId | null) => void;
  onClose: () => void;
}): React.JSX.Element {
  const current = resolveProductIcon({ name, icon: value });
  return (
    <Modal title="Elige el dibujo" onClose={onClose} maxWidthClass="max-w-xl">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
        {PRODUCT_ICONS.map((icon) => (
          <button
            key={icon.id}
            type="button"
            aria-pressed={icon.id === current}
            onClick={() => {
              onChange(icon.id);
              onClose();
            }}
            className={`flex flex-col items-center gap-1 rounded-xl border-2 p-2 text-[13px] leading-tight font-bold transition-colors ${
              icon.id === current
                ? 'border-cobalt bg-cobalt-wash text-cobalt'
                : 'border-transparent text-ink-muted hover:bg-hielo'
            }`}
          >
            <ProductArt icon={icon.id} className="h-14 w-14" />
            {icon.label}
          </button>
        ))}
      </div>
      {value !== null && (
        <ModalActions>
          <Button
            variant="ghost"
            onClick={() => {
              onChange(null);
              onClose();
            }}
          >
            Que se elija solo según el nombre
          </Button>
        </ModalActions>
      )}
    </Modal>
  );
}
