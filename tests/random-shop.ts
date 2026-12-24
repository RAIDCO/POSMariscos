import { createStore } from './helpers';

/** Everything that can be done at the shop, with random products, amounts and mistakes. */
export const PIN = '1234';

export type Shop = ReturnType<typeof createStore>;
export type Step = [kind: number, a: number, b: number, c: number];

const pick = <T>(list: readonly T[], n: number): T | undefined => list[n % list.length];
export const row = <T>(s: Shop, sql: string): T => s.db.prepare(sql).get() as T;
export const rows = <T>(s: Shop, sql: string): T[] => s.db.prepare(sql).all() as T[];

/** Most of the time the right PIN; sometimes a wrong one or none. */
const somePin = (n: number) => (n % 9 === 0 ? '0000' : n % 13 === 0 ? '' : PIN);
/** From one gram to thirty kilos, with the round weights people really use. */
const someQty = (n: number) => (n % 3 === 0 ? ((n % 12) + 1) * 250 : (n % 30_000) + 1);
const somePrice = (n: number) => (n % 2 === 0 ? ((n % 40) + 1) * 1000 : (n % 60_000) + 1);

type Action = (s: Shop, a: number, b: number, c: number) => unknown;

export const ACTIONS: Record<string, Action> = {
  buy: (s, a, b, c) => {
    const products = s.service.listProducts();
    s.service.receivePurchase({
      lines: Array.from({ length: (a % 3) + 1 }, (_, i) => ({
        productId: pick(products, b + i)!.id,
        qtyMilli: someQty(c + i),
        costTotalCents: a % 4 === 0 ? 0 : (c % 500_000) + 1,
      })),
    });
  },
  addToCart: (s, a, b, c) => {
    const product = pick(s.service.listProducts(), a)!;
    const pres = b % 4 === 0 ? pick(product.presentations, c) : undefined;
    const cart = pick(s.service.listCarts(), b)!;
    s.service.upsertCartItem(cart.id, product.id, pres?.id ?? null, pres?.qtyMilli ?? someQty(c));
  },
  removeAndMaybeUndo: (s, a, b, c) => {
    const item = pick(pick(s.service.listCarts(), a)!.items, b);
    if (!item) return;
    s.service.removeCartItem(item.id);
    if (c % 2 === 0) s.service.undoRemoveCartItem(item.id);
  },
  clearCart: (s, a) => s.service.clearCart(pick(s.service.listCarts(), a)!.id),
  specialPrice: (s, a, b, c) => {
    const item = pick(pick(s.service.listCarts(), a)!.items, b);
    if (item) {
      const price = c % 5 === 0 ? null : somePrice(c);
      s.service.setCartItemPriceOverride(item.id, price, s.worker.id, somePin(a));
    }
  },
  customerAndList: (s, a, b, c) => {
    const cart = pick(s.service.listCarts(), a)!;
    const customer = c % 3 === 0 ? null : (pick(s.service.listCustomers(), b)?.id ?? null);
    s.service.setCartCustomer(cart.id, customer);
    if (c % 4 === 0) s.service.setCartPriceList(cart.id, b % 2 ? 'wholesale' : 'retail');
  },
  charge: async (s, a, b, c) => {
    const cart = pick(s.service.listCarts(), a)!;
    const methods = ['cash', 'transfer', 'card', 'fiado'] as const;
    const first = pick(methods, b)!;
    const second = pick(methods, b + 1 + (c % 3))!;
    const part = cart.totalCents > 1 && c % 3 === 0 ? (b % (cart.totalCents - 1)) + 1 : 0;
    const wrong = c % 17 === 0 ? 1 : 0;
    const payments = [{ method: first, amountCents: cart.totalCents - part + wrong }];
    if (part > 0) payments.push({ method: second as typeof first, amountCents: part });
    await s.service.completeSale({ cartId: cart.id, payments, printReceipt: c % 2 === 0 });
  },
  cancelSale: (s, a, b) => {
    const sale = pick(s.service.listSales(50), a);
    if (!sale) return;
    const input = { saleId: sale.id, reason: 'Prueba', workerId: s.worker.id, pin: somePin(b) };
    s.service.voidSale(input);
  },
  correctSale: (s, a, b, c) => {
    const sale = pick(s.service.listSales(50), a);
    if (!sale) return;
    const input = { saleId: sale.id, reason: 'Prueba', workerId: s.worker.id, pin: somePin(b) };
    const cart = pick(s.service.listCarts(), c)!;
    s.service.voidAndReloadSaleToCart({ ...input, targetCartId: cart.id });
  },
  payDebt: (s, a, b, c) => {
    const customer = pick(s.service.listCustomers(), a)!;
    const debt = Math.max(1, customer.fiadoBalanceCents);
    const amount = c % 3 === 0 ? debt : (b % (debt + 500)) + 1;
    s.service.recordFiadoPayment(customer.id, amount, pick(['cash', 'transfer', 'card'], c)!);
  },
  correctDebt: (s, a, b, c) => {
    const customer = pick(s.service.listCustomers(), a)!;
    const delta = (b % 40_000) - 20_000;
    s.service.adjustFiadoBalance(customer.id, delta, 'Prueba', s.worker.id, somePin(c));
  },
  adjustStock: (s, a, b, c) => {
    const reason = pick(['home_use', 'shrinkage', 'other', 'count_fix'] as const, b)!;
    const sign = reason === 'count_fix' && c % 2 === 0 ? 1 : -1;
    s.service.adjustInventory({
      productId: pick(s.service.listProducts(), a)!.id,
      qtyDeltaMilli: sign * someQty(c),
      reason,
      workerId: s.worker.id,
      pin: somePin(b),
    });
  },
  pricesOfTheDay: (s, a, b, c) => {
    const p = pick(s.service.listProducts(), a)!;
    const retail = somePrice(b);
    s.service.bulkUpdatePrices({
      updates: [
        { productId: p.id, retailPriceCents: retail, wholesalePriceCents: Math.ceil(retail * 0.9) },
      ],
      workerId: s.worker.id,
      pin: somePin(c),
    });
  },
  newProduct: (s, a, b, c) => {
    const price = a % 3 === 0 ? 0 : somePrice(b);
    const product = s.service.upsertProduct({
      name: `Producto ${a}`,
      baseUnit: b % 3 === 0 ? 'piece' : 'kg',
      retailPriceCents: price,
      wholesalePriceCents: price,
      minStockMilli: 0,
      fastKey: c % 2 === 0,
      presentations: c % 3 === 0 ? [{ name: 'Bolsa', qtyMilli: 2000 }] : [],
    });
    if (c % 5 === 0) s.store.archiveProduct(product.id, s.worker.id, somePin(b));
  },
  priceAndCount: (s, a, b, c) => {
    const product = pick(s.service.listProducts(), a)!;
    s.store.prepareProduct({
      productId: product.id,
      workerId: s.worker.id,
      ...(b % 3 === 0 ? {} : { priceCents: somePrice(b) }),
      ...(c % 3 === 0 ? {} : { stockMilli: someQty(c) }),
    });
  },
  stopSelling: (s, a, b) => {
    if (s.service.listProducts().length > 3)
      s.store.archiveProduct(pick(s.service.listProducts(), a)!.id, s.worker.id, somePin(b));
  },
  openOrCloseDrawer: (s, a, b) => {
    const cut = s.service.getActiveCashCut();
    if (cut) s.service.closeCashCut(cut.id, a % 2 ? Math.max(0, cut.expectedCashCents) : b);
    else s.service.openCashCut(s.worker.id, b % 300_000);
  },
  moneyInOrOut: (s, a, b) =>
    s.service.addCashMovement({
      direction: a % 2 ? 'in' : 'out',
      amountCents: (b % 80_000) + 1,
      concept: 'Hielo',
      workerId: s.worker.id,
    }),
  order: (s, a, b, c) => {
    const orders = s.service.listOrders();
    const order = pick(orders, a);
    if (!order || a % 3 === 0)
      s.service.createOrder({
        customerId: pick(s.service.listCustomers(), b)?.id ?? null,
        dueAt: '2026-11-15',
        note: null,
        items: [{ productId: pick(s.service.listProducts(), b)!.id, qtyMilli: someQty(c) }],
      });
    else if (c % 2) s.service.loadOrderIntoCart(order.id, pick(s.service.listCarts(), b)!.id);
    else s.service.updateOrderStatus(order.id, pick(['pending', 'completed', 'cancelled'], b)!);
  },
  person: (s, a, b) => {
    const worker = pick(s.service.listWorkers(), a)!;
    if (b % 3 === 0) s.service.createWorker(`Persona ${a}`);
    // The one who signs everything in this test stays.
    else if (b % 3 === 1 && worker.id !== s.worker.id) s.store.archiveWorker(worker.id);
    else s.store.renameWorker(worker.id, `Nombre ${b}`);
  },
  wait: (s, a) => s.advanceMinutes(a % (3 * 24 * 60)),
};
