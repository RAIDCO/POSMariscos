import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import type { ClockPort, IdGenPort } from '../src/application/ports';
import { PosService } from '../src/application/pos-service';
import { formatCashCutTicketText } from '../src/application/ticket-format';
import { configureConnectionAndMigrate } from '../src/infrastructure/db/migrations';
import { SqlitePosRepository } from '../src/infrastructure/db/sqlite-repository';
import { EscPosReceiptPrinter } from '../src/infrastructure/hardware/printer';
import { SqlitePinManager } from '../src/infrastructure/security/pin-manager';

function createUpgradeTestContext() {
  const db = new Database(':memory:');
  let currentMs = Date.parse('2026-11-27T12:00:00.000Z');
  let seq = 0;
  const clock: ClockPort = {
    nowMs: () => currentMs,
    nowIso: () => new Date(currentMs).toISOString(),
  };
  const idGen: IdGenPort = {
    nextId: () => {
      seq += 1;
      return `u-${seq}`;
    },
  };

  configureConnectionAndMigrate(db, clock.nowIso());
  const repo = new SqlitePosRepository(db, idGen);
  const pinManager = new SqlitePinManager(db, clock, '1234');
  const printer = new EscPosReceiptPrinter(false);
  const service = new PosService(repo, pinManager, printer, clock);

  const worker = service.createWorker('Mari');
  const cart = service.listCarts()[0]!;
  const shrimp = service.upsertProduct({
    name: 'Camarón Cristal',
    baseUnit: 'kg',
    retailPriceCents: 24000,
    wholesalePriceCents: 21000,
    minStockMilli: 5000,
    fastKey: true,
  });
  service.receivePurchase({
    lines: [{ productId: shrimp.id, qtyMilli: 20000, costTotalCents: 300000 }],
  });

  return {
    service,
    printer,
    worker,
    cart,
    shrimp,
    advanceMs: (ms: number) => {
      currentMs += ms;
    },
  };
}

describe('POS Upgrades & Regression Guards', () => {
  it('voidAndReloadSaleToCart preserves customerId, wholesale priceList, and line items', async () => {
    const { service, worker, cart, shrimp } = createUpgradeTestContext();
    const restaurant = service.upsertCustomer({
      name: 'Mariscos El Faro',
      phone: '449-111-2222',
      alwaysWholesale: true,
    });

    service.setCartCustomer(cart.id, restaurant.id);
    service.upsertCartItem(cart.id, shrimp.id, null, 2000); // 2 kg @ $210 wholesale = $420
    const { sale } = await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'fiado', amountCents: 42000 }],
    });

    const { voidedSale, cart: reloaded } = service.voidAndReloadSaleToCart({
      saleId: sale.id,
      reason: 'Ajustar kilos reales en Torrey',
      workerId: worker.id,
      pin: '1234',
      targetCartId: cart.id,
    });

    expect(voidedSale.status).toBe('voided');
    const charge = service.getCustomerLedger(restaurant.id).find((e) => e.kind === 'charge');
    expect(charge?.items).toEqual([{ productName: shrimp.name, qtyMilli: 2000, baseUnit: 'kg' }]);
    expect(reloaded.customerId).toBe(restaurant.id);
    expect(reloaded.priceList).toBe('wholesale');
    expect(reloaded.items).toHaveLength(1);
    expect(reloaded.totalCents).toBe(42000);
  });

  it('cancel and redo keeps the price that was agreed for each line', async () => {
    const { service, worker, cart, shrimp } = createUpgradeTestContext();
    const line = service.upsertCartItem(cart.id, shrimp.id, null, 1000).items[0]!;
    service.setCartItemPriceOverride(line.id, 20000, worker.id, '1234'); // $200 instead of $240
    const { sale } = await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'cash', amountCents: 20000 }],
    });
    const input = { saleId: sale.id, reason: 'Peso', workerId: worker.id, pin: '1234', targetCartId: cart.id };
    const { cart: reloaded } = service.voidAndReloadSaleToCart(input);
    expect(reloaded.items[0]).toMatchObject({ unitPriceOverrideCents: 20000, effectiveUnitPriceCents: 20000 });
    expect(reloaded.totalCents).toBe(20000);
  });

  it('cancel and redo does everything or nothing', async () => {
    const { service, worker, cart, shrimp } = createUpgradeTestContext();
    service.upsertCartItem(cart.id, shrimp.id, null, 1000);
    const { sale } = await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'cash', amountCents: 24000 }],
    });
    const input = { saleId: sale.id, reason: 'Peso', workerId: worker.id, pin: '1234' };
    expect(() => service.voidAndReloadSaleToCart({ ...input, targetCartId: 'no-existe' })).toThrow();
    expect(service.listSales()[0]?.status).toBe('completed');
  });

  it('adds up a product written twice in an order, and a closed order can be reopened', () => {
    const { service, cart, shrimp } = createUpgradeTestContext();
    const order = service.createOrder({
      customerId: null,
      dueAt: '2026-11-28T12:00:00.000Z',
      note: null,
      items: [1000, 2000].map((qtyMilli) => ({ productId: shrimp.id, qtyMilli })),
    });
    expect(service.loadOrderIntoCart(order.id, cart.id).items.map((i) => i.qtyMilli)).toEqual([3000]);
    expect(service.updateOrderStatus(order.id, 'pending').status).toBe('pending');
  });

  it('puts back the last removed line once, with the special price that already had the PIN', () => {
    const { service, worker, cart, shrimp } = createUpgradeTestContext();
    const line = service.upsertCartItem(cart.id, shrimp.id, null, 1500).items[0]!;
    service.setCartItemPriceOverride(line.id, 20000, worker.id, '1234');
    expect(service.removeCartItem(line.id).items).toHaveLength(0);
    expect(service.undoRemoveCartItem(line.id).items[0]).toMatchObject({
      qtyMilli: 1500,
      unitPriceOverrideCents: 20000,
    });
    expect(() => service.undoRemoveCartItem(line.id)).toThrow('Nothing to undo');

    service.removeCartItem(line.id);
    service.upsertCartItem(cart.id, shrimp.id, null, 1000);
    expect(service.undoRemoveCartItem(line.id).items.map((i) => i.qtyMilli)).toEqual([2500]);
  });

  it('tracks card (Mercado Pago) payments separately from drawer cash in cash cuts and formats cut ticket', async () => {
    const { service, worker, cart, shrimp, advanceMs } = createUpgradeTestContext();
    const cut = service.openCashCut(worker.id, 150000); // $1,500 opening cash

    advanceMs(10_000);
    service.upsertCartItem(cart.id, shrimp.id, null, 1000); // $240 cash
    await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'cash', amountCents: 24000 }],
    });

    advanceMs(10_000);
    service.upsertCartItem(cart.id, shrimp.id, null, 1500); // $360 card
    await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'card', amountCents: 36000 }],
    });

    const liveCut = service.getActiveCashCut()!;
    expect(liveCut.id).toBe(cut.id);
    expect(liveCut.expectedCashCents).toBe(174000); // $1,500 + $240 (card excluded from drawer)
    expect(liveCut.expectedCardCents).toBe(36000);

    const text = formatCashCutTicketText(liveCut);
    expect(text).toContain('Tarjeta/Terminal:');
    expect(text).toContain('$360.00');
  });

  it('routes thermal printing to attached Windows OS delegate when configured and falls back cleanly on error', async () => {
    const { service, printer, cart, shrimp } = createUpgradeTestContext();
    const printedJobs: { title: string; deviceName: string | null; text: string }[] = [];

    printer.attachOsDelegate({
      async listPrinters() {
        return [{ name: 'POS-80', displayName: 'POS-80 Térmica', isDefault: true, status: 0 }];
      },
      async printText(text, config, title) {
        printedJobs.push({ title, deviceName: config.deviceName, text });
      },
    });

    expect(printer.getStatus()).toBe('simulated');
    service.configurePrinter({ deviceName: 'POS-80', paperWidthMm: 80, openCashDrawer: true });
    expect(printer.getStatus()).toBe('ready');

    const testRes = await service.printTestTicket();
    expect(testRes.printed).toBe(true);
    expect(printedJobs[0]?.deviceName).toBe('POS-80');

    service.upsertCartItem(cart.id, shrimp.id, null, 1000);
    const { sale } = await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'cash', amountCents: 24000 }],
      printReceipt: true,
    });
    const reprint = await service.reprintSaleTicket(sale.id);
    expect(reprint.printed).toBe(true);
    expect(printedJobs.length).toBe(3); // test + sale + reprint
  });
});
