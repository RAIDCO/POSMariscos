import React, { useCallback, useState } from 'react';
import type { ProductDto } from '../../../application/types';
import type { Notify } from '../../components/layout/navigation-types';
import { PrepareModal } from '../../components/products/PrepareModal';
import { isReadyToSell } from '../../components/products/readiness';

type Next = (product: ProductDto) => void;

/**
 * Stands between choosing a product and selling it. When it still has no price or nobody has
 * counted it, that is asked first and then the sale goes on where it was.
 */
export function usePrepare({
  workerId,
  onRefresh,
  onNotify,
}: {
  workerId: string;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): {
  whenReady: (product: ProductDto, next: Next) => void;
  preparing: boolean;
  prepareModal: React.JSX.Element | null;
} {
  const [pending, setPending] = useState<{ product: ProductDto; next: Next } | null>(null);

  const whenReady = useCallback((product: ProductDto, next: Next) => {
    if (isReadyToSell(product)) next(product);
    else setPending({ product, next });
  }, []);

  return {
    whenReady,
    preparing: pending !== null,
    prepareModal: pending && (
      <PrepareModal
        key={pending.product.id}
        product={pending.product}
        workerId={workerId}
        saveLabel="Guardar y vender"
        onReady={async (saved) => {
          await onRefresh();
          setPending(null);
          pending.next(saved);
        }}
        onClose={() => setPending(null)}
        onNotify={onNotify}
      />
    ),
  };
}
