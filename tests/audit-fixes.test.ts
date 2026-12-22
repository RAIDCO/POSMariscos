import { describe, expect, it, vi } from 'vitest';
import { WindowsRawPrinter } from '../src/infrastructure/hardware/windows-raw-print';
import { createStore } from './helpers';

const PIN = '1234';

describe('Found by the December 2026 audit', () => {
  it('opens the drawer for a cash sale without a paper ticket, and not for a card one', async () => {
    const s = createStore();
    const open = vi.spyOn(s.printer, 'openCashDrawer');
    const p = s.addProduct();
    s.buy(p.id);
    await s.sell(p.id);
    expect(open).toHaveBeenCalledTimes(1);
    s.service.upsertCartItem(s.cart.id, p.id, null, 1000);
    const payments = [{ method: 'card' as const, amountCents: 20_000 }];
    await s.service.completeSale({ cartId: s.cart.id, payments, printReceipt: false });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('keeps the sale when the drawer fails', async () => {
    const s = createStore();
    vi.spyOn(s.printer, 'openCashDrawer').mockRejectedValue(new Error('USB'));
    const p = s.addProduct();
    s.buy(p.id);
    expect((await s.sell(p.id)).status).toBe('completed');
  });

  it('goes back to retail prices when a wholesale customer is taken off the account', () => {
    const s = createStore();
    const faro = s.service.upsertCustomer({ name: 'El Faro', alwaysWholesale: true });
    expect(s.service.setCartCustomer(s.cart.id, faro.id).priceList).toBe('wholesale');
    expect(s.service.setCartCustomer(s.cart.id, null).priceList).toBe('retail');
    s.service.setCartPriceList(s.cart.id, 'wholesale'); // chosen by hand, so it stays
    expect(s.service.setCartCustomer(s.cart.id, null).priceList).toBe('wholesale');
  });

  it('does not put a cancelled sale back in an account a second time', async () => {
    const s = createStore();
    const p = s.addProduct();
    s.buy(p.id);
    const sale = await s.sell(p.id);
    const input = { saleId: sale.id, reason: 'x', workerId: s.worker.id, pin: PIN, targetCartId: s.cart.id };
    s.service.voidAndReloadSaleToCart(input);
    expect(() => s.service.voidAndReloadSaleToCart(input)).toThrow('already voided');
  });

  it('lets the credit left by a cancelled fiado sale be used up little by little', async () => {
    const s = createStore();
    const p = s.addProduct();
    s.buy(p.id);
    const ana = s.service.upsertCustomer({ name: 'Ana', alwaysWholesale: false });
    s.service.setCartCustomer(s.cart.id, ana.id);
    s.service.upsertCartItem(s.cart.id, p.id, null, 1000);
    const payments = [{ method: 'fiado' as const, amountCents: 20_000 }];
    const { sale } = await s.service.completeSale({ cartId: s.cart.id, payments, printReceipt: false });
    s.service.recordFiadoPayment(ana.id, 15_000, 'cash');
    s.service.voidSale({ saleId: sale.id, reason: 'x', workerId: s.worker.id, pin: PIN });
    const adjust = (deltaCents: number) =>
      s.service.adjustFiadoBalance(ana.id, deltaCents, 'x', s.worker.id, PIN);
    expect(adjust(5000).fiadoBalanceCents).toBe(-10_000);
    expect(() => adjust(-100)).toThrow('negative');
  });

  it('still counts who sold what after that person leaves', async () => {
    const s = createStore();
    const p = s.addProduct();
    s.buy(p.id);
    await s.sell(p.id);
    s.db.prepare('UPDATE workers SET active = 0 WHERE id = ?').run(s.worker.id);
    const range = { fromIso: '2026-11-01T00:00:00.000Z', toIso: '2026-12-01T00:00:00.000Z' };
    const report = s.service.getProfitReport(PIN, s.worker.id, range);
    expect(report.salesByWorker).toMatchObject([{ workerName: 'Mari', totalCents: 20_000 }]);
  });

  it('only a count can add stock, not "for home" or shrinkage', () => {
    const s = createStore();
    const p = s.addProduct();
    const input = { productId: p.id, qtyDeltaMilli: 4000, workerId: s.worker.id };
    expect(() => s.service.adjustInventory({ ...input, reason: 'home_use' })).toThrow('Only a count');
  });

  it.runIf(process.platform === 'win32')('a print helper that dies fails the ticket, not the program', async () => {
    const root = process.env['SystemRoot'];
    process.env['SystemRoot'] = 'C:\\no-existe';
    const printer = new WindowsRawPrinter();
    try {
      await expect(printer.send(new Uint8Array([1]), 'X', 'x')).rejects.toThrow();
      await expect(printer.send(new Uint8Array([1]), 'X', 'x')).rejects.toThrow();
    } finally {
      process.env['SystemRoot'] = root;
      printer.dispose();
    }
  });
});
