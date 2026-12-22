import { useCallback, useEffect, useRef, useState } from 'react';
import type { CartDto, CartItemDto, ProductDto } from '../../../application/types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { errorMessage } from '../../error-messages';

export function lineKey(productId: string, presentationId: string | null): string {
  return `${productId}:${presentationId ?? ''}`;
}

/**
 * Changes to the open accounts, one after another. Two quick taps on "1 kg" have to add two kilos,
 * so each change starts from what the previous one left and not from what the screen still shows.
 */
export function useCartActions(
  carts: CartDto[],
  activeCart: CartDto | undefined,
  onRefresh: () => Promise<void>,
  onNotify: Notify,
) {
  const latest = useRef(new Map<string, CartDto>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const changes = useRef(0);
  /** `${lineKey}#${n}`: the line that just changed, so it can replay its entrance. */
  const [flashToken, setFlashToken] = useState<string | null>(null);

  useEffect(() => {
    latest.current = new Map(carts.map((c) => [c.id, c]));
  }, [carts]);

  const run = useCallback(
    (action: () => Promise<unknown>): Promise<boolean> => {
      const result = queue.current.then(async () => {
        try {
          await action();
          await onRefresh();
          return true;
        } catch (err) {
          onNotify(errorMessage(err), 'error');
          return false;
        }
      });
      queue.current = result;
      return result;
    },
    [onRefresh, onNotify],
  );

  const cartId = activeCart?.id;
  const setLine = useCallback(
    async (
      product: ProductDto,
      qtyMilli: number,
      presentationId: string | null,
      mode: 'add' | 'replace',
    ): Promise<boolean> => {
      if (!cartId) return false;
      const ok = await run(async () => {
        const line = latest.current
          .get(cartId)
          ?.items.find((i) => i.productId === product.id && i.presentationId === presentationId);
        const next = mode === 'replace' ? qtyMilli : (line?.qtyMilli ?? 0) + qtyMilli;
        const cart = await posClient.upsertCartItem(cartId, product.id, presentationId, next);
        latest.current.set(cartId, cart);
      });
      if (ok) {
        changes.current += 1;
        setFlashToken(`${lineKey(product.id, presentationId)}#${changes.current}`);
      }
      return ok;
    },
    [cartId, run],
  );

  /** Goes away at once and can be brought back, so nobody has to confirm every time. */
  const removeLine = useCallback(
    (item: CartItemDto) => {
      void run(() => posClient.removeCartItem(item.id)).then((removed) => {
        if (!removed) return;
        onNotify(`Quitaste ${item.productName}`, 'success', {
          label: 'Deshacer',
          run: () => void run(() => posClient.undoRemoveCartItem(item.id)),
        });
      });
    },
    [run, onNotify],
  );

  return { run, setLine, removeLine, flashToken };
}
