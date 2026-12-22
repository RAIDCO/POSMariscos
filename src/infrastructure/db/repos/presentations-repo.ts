import type { UpsertProductInput } from '../../../application/types';
import type { DbContext } from './outbox-audit-helper';

/**
 * Saves the boxes and bags of a product. Presentations already used in a purchase, a sale or an
 * open cart are referenced by those rows, so removing one retires it instead of deleting it.
 */
export function savePresentations(
  ctx: DbContext,
  productId: string,
  presentations: NonNullable<UpsertProductInput['presentations']>,
  nowIso: string,
): void {
  const keep = new Set(presentations.map((pr) => pr.id).filter((id) => id !== undefined));
  const current = ctx.db
    .prepare('SELECT id FROM presentations WHERE product_id = ? AND active = 1')
    .all(productId) as { id: string }[];

  // Retire first: this frees their barcodes for the ones being saved below.
  const retire = ctx.db.prepare(
    'UPDATE presentations SET active = 0, barcode = NULL, updated_at = ? WHERE id = ?',
  );
  for (const row of current) {
    if (!keep.has(row.id)) retire.run(nowIso, row.id);
  }

  const upsert = ctx.db.prepare(
    `INSERT INTO presentations (id, product_id, name, qty_milli, barcode, active, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       qty_milli = excluded.qty_milli,
       barcode = excluded.barcode,
       active = 1,
       updated_at = excluded.updated_at`,
  );
  for (const pr of presentations) {
    upsert.run(
      pr.id ?? ctx.idGen.nextId(),
      productId,
      pr.name.trim(),
      pr.qtyMilli,
      pr.barcode ?? null,
      nowIso,
    );
  }
}
