import { useEffect, useState } from 'react';
import { posClient } from '../../api';

/*
 * Photos are asked for only when a picture is about to show, all the ones of a screen in a single
 * request, and kept while the program is open. A new photo has a new date, so it is asked again.
 */
const cache = new Map<string, string>();
const waiting = new Map<string, Set<(photo: string) => void>>();
let scheduled = false;

const keyOf = (productId: string, photoAt: string) => `${productId}|${photoAt}`;

async function fetchWaiting(): Promise<void> {
  scheduled = false;
  const batch = [...waiting.entries()];
  waiting.clear();
  const photos = await posClient
    .getProductPhotos([...new Set(batch.map(([key]) => key.slice(0, key.lastIndexOf('|'))))])
    .catch((): Record<string, string> => ({}));
  for (const [key, listeners] of batch) {
    const photo = photos[key.slice(0, key.lastIndexOf('|'))];
    if (!photo) continue;
    cache.set(key, photo);
    for (const listener of listeners) listener(photo);
  }
}

/** The photo of a product, or null while it loads or when there is none. */
export function useProductPhoto(
  productId: string | undefined,
  photoAt: string | null | undefined,
): string | null {
  const key = productId && photoAt ? keyOf(productId, photoAt) : null;
  const [, redraw] = useState(0);

  useEffect(() => {
    if (!key || cache.has(key)) return;
    const listener = () => redraw((n) => n + 1);
    const listeners = waiting.get(key) ?? new Set();
    listeners.add(listener);
    waiting.set(key, listeners);
    if (!scheduled) {
      scheduled = true;
      setTimeout(() => void fetchWaiting(), 0);
    }
    return () => {
      listeners.delete(listener);
    };
  }, [key]);

  return key ? (cache.get(key) ?? null) : null;
}
