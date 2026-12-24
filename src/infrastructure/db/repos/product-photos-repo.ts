import type { DbContext } from './outbox-audit-helper';

/** null takes the photo away. */
export function saveProductPhoto(
  ctx: DbContext,
  productId: string,
  photo: string | null,
  nowIso: string,
): void {
  if (photo === null) {
    ctx.db.prepare('DELETE FROM product_photos WHERE product_id = ?').run(productId);
    return;
  }
  ctx.db
    .prepare(
      `INSERT INTO product_photos (product_id, data, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(product_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    )
    .run(productId, photo, nowIso);
}

/** Photos by product id. Products without one are simply missing. */
export function getProductPhotos(
  ctx: DbContext,
  productIds: readonly string[],
): Record<string, string> {
  const find = ctx.db.prepare('SELECT data FROM product_photos WHERE product_id = ?');
  const photos: Record<string, string> = {};
  for (const id of productIds) {
    const row = find.get(id) as { data: string } | undefined;
    if (row) photos[id] = row.data;
  }
  return photos;
}
