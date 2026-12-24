import type { PrepareProductInput } from '../../../application/types';
import { assertInt } from '../../../domain/money';
import { adjustInventory } from './inventory-repo';
import { type DbContext, recordAudit } from './outbox-audit-helper';

/** First price and first count of a product, together or apart. Later changes go through the PIN. */
export function prepareProduct(ctx: DbContext, input: PrepareProductInput, nowIso: string): void {
  const { productId, workerId, priceCents, stockMilli } = input;
  ctx.db.transaction(() => {
    const product = ctx.db
      .prepare(
        `SELECT retail_price_cents AS price,
                EXISTS (SELECT 1 FROM batches WHERE product_id = products.id) AS counted
         FROM products WHERE id = ? AND active = 1`,
      )
      .get(productId) as { price: number; counted: number } | undefined;
    if (!product) throw new Error(`Product ${productId} not found`);

    if (priceCents !== undefined) {
      assertInt(priceCents, 'priceCents');
      if (product.price !== 0) throw new Error('Product already has a price');
      ctx.db
        .prepare(
          `UPDATE products SET retail_price_cents = ?, updated_at = ?,
             wholesale_price_cents = CASE WHEN wholesale_price_cents = 0 THEN ? ELSE wholesale_price_cents END
           WHERE id = ?`,
        )
        .run(priceCents, nowIso, priceCents, productId);
      recordAudit(ctx, {
        action: 'first_price',
        entity: 'product',
        entityId: productId,
        workerId,
        pinUsed: false,
        detail: { priceCents },
        nowIso,
      });
    }

    if (stockMilli !== undefined) {
      if (product.counted) throw new Error('Product was already counted');
      const count = {
        productId,
        workerId,
        qtyDeltaMilli: stockMilli,
        reason: 'count_fix',
      } as const;
      adjustInventory(ctx, { ...count, note: 'Primer conteo' }, false, nowIso);
    }
  })();
}
