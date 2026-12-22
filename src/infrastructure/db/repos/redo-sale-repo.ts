import type { CartDto, SaleDto } from '../../../application/types';
import { clearCart, getCartDto, setCartCustomer, setCartPriceList, upsertCartItem } from './cart-repo';
import type { DbContext } from './outbox-audit-helper';
import { getSaleById, voidSaleTransaction } from './sales-query-void-repo';

/**
 * Cancels a sale and puts it back in a cart to be corrected, all or nothing. Each line keeps the
 * price that was charged, even if it was agreed by hand or the catalog changed since.
 */
export function voidSaleIntoCart(
  ctx: DbContext,
  input: { saleId: string; reason: string; workerId: string; targetCartId: string },
  nowIso: string,
): { voidedSale: SaleDto; cart: CartDto } {
  const run = ctx.db.transaction(() => {
    const sale = getSaleById(ctx, input.saleId);
    if (!sale) throw new Error(`Sale ${input.saleId} not found`);
    if (sale.status === 'voided') throw new Error('Sale is already voided');
    const cartId = input.targetCartId;
    const voidedSale = voidSaleTransaction(ctx, sale.id, input.reason, input.workerId, nowIso);

    clearCart(ctx, cartId, nowIso);
    if (sale.customerId) setCartCustomer(ctx, cartId, sale.customerId, nowIso);
    setCartPriceList(ctx, cartId, sale.priceList, nowIso);
    const keepPrice = ctx.db.prepare(
      'UPDATE cart_items SET unit_price_override_cents = ? WHERE id = ?',
    );
    for (const item of sale.items) {
      const cart = upsertCartItem(ctx, cartId, item.productId, item.presentationId, item.qtyMilli, nowIso);
      const line = cart.items.find(
        (l) => l.productId === item.productId && l.presentationId === item.presentationId,
      );
      if (line && line.effectiveUnitPriceCents !== item.unitPriceCents) {
        keepPrice.run(item.unitPriceCents, line.id);
      }
    }
    return { voidedSale, cart: getCartDto(ctx, cartId) };
  });
  return run();
}
