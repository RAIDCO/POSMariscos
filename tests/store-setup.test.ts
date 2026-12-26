import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { configureConnectionAndMigrate, MIGRATIONS } from '../src/infrastructure/db/migrations';
import { createPosRuntime } from '../src/main/dispatcher';
import { createStore } from './helpers';

describe('Editing the catalog', () => {
  it('edits a product whose box was already bought and sold (used to fail on a foreign key)', async () => {
    const { service, addProduct, buy, sell } = createStore();
    const product = addProduct('Camarón', {
      presentations: [
        { name: 'Bolsa 2 kg', qtyMilli: 2000, barcode: '111' },
        { name: 'Caja', qtyMilli: null, barcode: '222' },
      ],
    });
    const bag = product.presentations.find((p) => p.name === 'Bolsa 2 kg')!;
    buy(product.id, 10_000, bag.id);
    const sale = await sell(product.id, 2000, bag.id);

    // Rename one, drop the bag that has history, and reuse its barcode in a new one.
    const box = product.presentations.find((p) => p.name === 'Caja')!;
    const edited = service.upsertProduct({
      ...product,
      name: 'Camarón grande',
      presentations: [
        { id: box.id, name: 'Caja maqueta', qtyMilli: null, barcode: '222' },
        { name: 'Bolsa 3 kg', qtyMilli: 3000, barcode: '111' },
      ],
    });

    expect(edited.name).toBe('Camarón grande');
    expect(edited.presentations.map((p) => p.name).sort()).toEqual(['Bolsa 3 kg', 'Caja maqueta']);
    expect(edited.presentations.find((p) => p.id === box.id)?.name).toBe('Caja maqueta');
    const past = service.listSales().find((s) => s.id === sale.id)!;
    expect(past.items[0]?.presentationName).toBe('Bolsa 2 kg');
  });

  it('remembers the price there was before, and who changed it', () => {
    const { service, addProduct, worker } = createStore();
    const product = addProduct();
    service.upsertProduct({ ...product, name: 'Otro' });
    expect(service.listAuditLogs()).toEqual([]);
    service.upsertProduct({ ...product, retailPriceCents: 100, workerId: worker.id });
    const [change] = service.listAuditLogs();
    expect(change).toMatchObject({ action: 'product_price_change', workerId: worker.id });
    expect(change?.detailJson).toContain('"before":{"retail":20000');
  });

  it('takes how much there really is and writes down the difference', () => {
    const { db, service, addProduct, buy, worker } = createStore();
    const product = addProduct();
    buy(product.id, 5000);
    const count = (countedMilli: number) =>
      service.upsertProduct({ ...product, countedMilli, workerId: worker.id }).stockMilli;
    expect([count(3500), count(3500), count(6000), count(0)]).toEqual([3500, 3500, 6000, 0]);
    const fixes = db.prepare('SELECT qty_delta_milli AS d, reason FROM inventory_adjustments ORDER BY rowid').all();
    expect(fixes.map((f) => (f as { d: number }).d)).toEqual([-1500, 2500, -3500, -2500]);
    // Somebody has to answer for it, and nothing is saved half way.
    expect(() => service.upsertProduct({ ...product, name: 'X', countedMilli: 1 })).toThrow('answer');
    expect(service.listProducts()[0]?.name).toBe('Camarón');
  });

  it('removes a product from every screen, frees its barcode and keeps its past sales', async () => {
    const { service, store, addProduct, buy, sell, worker, cart } = createStore();
    const product = service.upsertProduct({ ...addProduct(), barcode: '999' });
    buy(product.id);
    await sell(product.id);
    service.upsertCartItem(cart.id, product.id, null, 500);

    store.archiveProduct(product.id, worker.id);

    expect(service.listProducts()).toEqual([]);
    expect(service.listCarts()[0]?.items).toEqual([]);
    expect(service.listSales()[0]?.items[0]?.productName).toBe('Camarón');
    expect(service.upsertProduct({ ...addProduct('Nuevo'), barcode: '999' }).barcode).toBe('999');
  });
});

describe('Cash drawer', () => {
  it('counts money taken out or put in, so the cut matches the drawer', async () => {
    const { service, addProduct, buy, sell, worker } = createStore();
    const product = addProduct();
    buy(product.id);
    const move = (direction: 'in' | 'out', amountCents: number, concept: string) =>
      service.addCashMovement({ direction, amountCents, concept, workerId: worker.id });
    expect(() => move('out', 100, 'Hielo')).toThrow('Active cash cut not found');

    const cut = service.openCashCut(worker.id, 50_000);
    await sell(product.id, 1000); // $200.00
    move('out', 15_000, 'Hielo');
    expect(move('in', 5000, 'Cambio').expectedCashCents).toBe(60_000);
    expect(() => move('out', 60_001, 'De más')).toThrow('exceeds drawer cash');

    const closed = service.closeCashCut(cut.id, 60_000);
    expect(closed).toMatchObject({ cashInCents: 5000, cashOutCents: 15_000, differenceCents: 0 });
    expect(closed.movements.map((m) => m.concept)).toEqual(['Cambio', 'Hielo']);
  });

  it('never rewrites a closed cut when one of its sales is cancelled the next day', async () => {
    const { service, addProduct, buy, sell, worker, advanceMinutes } = createStore();
    const product = addProduct();
    buy(product.id);
    const monday = service.openCashCut(worker.id, 0);
    const sale = await sell(product.id, 1000);
    advanceMinutes(60);
    service.closeCashCut(monday.id, 20_000);
    advanceMinutes(60);
    service.openCashCut(worker.id, 50_000);
    advanceMinutes(60);
    service.voidSale({ saleId: sale.id, reason: 'Error', workerId: worker.id });

    expect(service.listCashCuts().find((c) => c.id === monday.id)?.differenceCents).toBe(0);
    expect(service.getActiveCashCut()?.expectedCashCents).toBe(30_000); // $200 went back out today
  });

  it('reports profit only for the chosen period', async () => {
    const { service, addProduct, buy, sell, clock, advanceMinutes } = createStore();
    const product = addProduct();
    buy(product.id);
    await sell(product.id, 1000);
    advanceMinutes(24 * 60);
    const today = clock.nowIso();
    await sell(product.id, 2000);

    const report = (fromIso: string | null, toIso: string | null) =>
      service.getProfitReport({ fromIso, toIso }).totalRevenueCents;
    expect(report(null, null)).toBe(60_000);
    expect(report(today, null)).toBe(40_000);
    expect(report(null, today)).toBe(20_000);
    expect(service.listSalesInRange(today, '2026-12-31T00:00:00.000Z')).toHaveLength(1);
  });
});

describe('Getting the store ready', () => {
  it('clears the sample data once, keeping people, categories and the passcode', async () => {
    const { service, store } = createPosRuntime(':memory:');
    const worker = service.listWorkers()[0]!;
    const cart = service.listCarts()[0]!;
    const product = service.listProducts().find((p) => p.baseUnit === 'kg')!;
    const { totalCents } = service.upsertCartItem(cart.id, product.id, null, 1000);
    const { sale } = await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'cash', amountCents: totalCents }],
    });
    service.voidSale({ saleId: sale.id, reason: 'x', workerId: worker.id });
    service.addCashMovement({ direction: 'in', amountCents: 1, concept: 'x', workerId: worker.id });
    expect(store.getDemoDataStatus()).toEqual({ present: true, salesCount: 1 });

    store.clearDemoData(worker.id);

    // The shop's own list stays, with its prices, and is counted again.
    const products = service.listProducts();
    expect(products).toHaveLength(222);
    expect(products.some((p) => p.id === product.id)).toBe(false);
    expect(products.every((p) => p.stockMilli === 0 && p.lastEntryAt === null)).toBe(true);
    expect(service.listSales()).toEqual([]);
    expect(service.listCustomers()).toEqual([]);
    expect(service.getActiveCashCut()).toBeNull();
    expect(service.listWorkers()).toHaveLength(4);
    expect(service.listCategories()).toHaveLength(10);
    expect(service.listCategories()[0]?.name).toBe('Mariscos');
    expect(store.getDemoDataStatus().present).toBe(false);
    expect(() => store.clearDemoData(worker.id)).toThrow('no sample data');
  });

  it('never removes the last worker or one with an open account', () => {
    const { service, store, worker, cart, addProduct } = createStore();
    expect(() => store.archiveWorker(worker.id)).toThrow('At least one');
    const other = service.createWorker('Juan');
    service.upsertCartItem(cart.id, addProduct().id, null, 1000);
    expect(() => store.archiveWorker(worker.id)).toThrow('open account');
    store.archiveWorker(other.id);
    expect(service.listCarts()).toHaveLength(1);
    store.renameWorker(worker.id, 'María');
    expect(service.listCarts()[0]?.workerName).toBe('María');
  });
});

describe('Updating a store that already exists', () => {
  it('keeps its data, queues everything for the cloud and adds the fridges', () => {
    const db = new Database(':memory:');
    db.exec(MIGRATIONS[0]!.sql);
    db.exec(`
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, 'x');
      INSERT INTO terminals (id, name) VALUES ('t', 'Caja');
      INSERT INTO products (id, name, base_unit, retail_price_cents, wholesale_price_cents,
        min_stock_milli, max_days_in_stock, fast_key, active, updated_at)
        VALUES ('p1', 'Pulpo', 'kg', 100, 90, 0, 4, 1, 1, 'x');
      INSERT INTO sync_outbox (table_name, record_id, op, payload, status, created_at)
        VALUES ('products', 'p1', 'UPSERT', '{}', 'synced', 'x');`);

    configureConnectionAndMigrate(db, '2026-12-22T00:00:00.000Z');

    const product = db.prepare('SELECT name, fridge_id, icon FROM products').get();
    // It used to show a picture guessed from the name; now that picture is written down.
    expect(product).toEqual({ name: 'Pulpo', fridge_id: null, icon: 'octopus' });
    expect(db.prepare('SELECT COUNT(*) AS c FROM fridges').get()).toEqual({ c: 3 });
    const pending = db.prepare(`SELECT status FROM sync_outbox WHERE record_id = 'p1'`).all();
    expect(new Set(pending.map((p) => (p as { status: string }).status))).toEqual(
      new Set(['pending']),
    );
    // A second start finds nothing left to do.
    expect(() => configureConnectionAndMigrate(db, '2026-12-23T00:00:00.000Z')).not.toThrow();
  });
});
