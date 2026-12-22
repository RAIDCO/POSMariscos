import Database from 'better-sqlite3';
import { PinGuard } from '../src/application/pin-guard';
import type { ClockPort, IdGenPort } from '../src/application/ports';
import { PosService } from '../src/application/pos-service';
import { StoreService } from '../src/application/store-service';
import { configureConnectionAndMigrate } from '../src/infrastructure/db/migrations';
import { SqlitePosRepository } from '../src/infrastructure/db/sqlite-repository';
import { SqliteStoreRepository } from '../src/infrastructure/db/sqlite-store-repository';
import { EscPosReceiptPrinter } from '../src/infrastructure/hardware/printer';
import { SqlitePinManager } from '../src/infrastructure/security/pin-manager';

/** A whole store in memory, with a clock the test controls. */
export function createStore(startIso = '2026-11-10T15:00:00.000Z') {
  const db = new Database(':memory:');
  let nowMs = Date.parse(startIso);
  let seq = 0;
  const clock: ClockPort = { nowMs: () => nowMs, nowIso: () => new Date(nowMs).toISOString() };
  const idGen: IdGenPort = { nextId: () => `id-${++seq}` };

  configureConnectionAndMigrate(db, clock.nowIso());
  const repo = new SqlitePosRepository(db, idGen);
  const pin = new SqlitePinManager(db, clock, '1234');
  const printer = new EscPosReceiptPrinter(false);
  const service = new PosService(repo, pin, printer, clock);
  const store = new StoreService(
    new SqliteStoreRepository(repo.ctx),
    repo,
    new PinGuard(repo, pin, clock),
    pin,
    printer,
    clock,
  );
  const worker = service.createWorker('Mari');
  const cart = service.listCarts()[0]!;
  return {
    db,
    ctx: repo.ctx,
    clock,
    printer,
    service,
    store,
    worker,
    cart,
    advanceMinutes: (minutes: number) => {
      nowMs += minutes * 60_000;
    },
    addProduct: (name = 'Camarón', extra: { presentations?: { name: string; qtyMilli: number | null; barcode?: string }[] } = {}) =>
      service.upsertProduct({
        name,
        baseUnit: 'kg',
        retailPriceCents: 20_000,
        wholesalePriceCents: 18_000,
        minStockMilli: 0,
        fastKey: true,
        ...extra,
      }),
    buy: (productId: string, qtyMilli = 10_000, presentationId?: string) =>
      service.receivePurchase({
        lines: [{ productId, qtyMilli, costTotalCents: 100_000, presentationId }],
      }),
    sell: async (productId: string, qtyMilli = 1000, presentationId: string | null = null) => {
      const total = service.upsertCartItem(cart.id, productId, presentationId, qtyMilli).totalCents;
      const res = await service.completeSale({
        cartId: cart.id,
        payments: [{ method: 'cash', amountCents: total }],
        printReceipt: false,
      });
      return res.sale;
    },
  };
}
