import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { PinAuthorizationError } from '../src/application/pin-guard';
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

  it('asks for the PIN to change the price of an existing product, but not to rename it', () => {
    const { service, addProduct, worker } = createStore();
    const product = addProduct();
    expect(service.upsertProduct({ ...product, name: 'Otro' }).name).toBe('Otro');

    const cheaper = { ...product, retailPriceCents: 100, workerId: worker.id };
    expect(() => service.upsertProduct(cheaper)).toThrow(PinAuthorizationError);
    expect(service.listProducts()[0]?.retailPriceCents).toBe(20_000);
    expect(service.upsertProduct({ ...cheaper, pin: '1234' }).retailPriceCents).toBe(100);
    expect(service.listAuditLogs().map((a) => a.action)).toContain('product_price_change');
  });

  it('removes a product from every screen, frees its barcode and keeps its past sales', async () => {
    const { service, store, addProduct, buy, sell, worker, cart } = createStore();
    const product = service.upsertProduct({ ...addProduct(), barcode: '999' });
    buy(product.id);
    await sell(product.id);
    service.upsertCartItem(cart.id, product.id, null, 500);

    expect(() => store.archiveProduct(product.id, worker.id, '0000')).toThrow(
      PinAuthorizationError,
    );
    store.archiveProduct(product.id, worker.id, '1234');

    expect(service.listProducts()).toEqual([]);
    expect(service.listCarts()[0]?.items).toEqual([]);
    expect(service.listSales()[0]?.items[0]?.productName).toBe('Camarón');
    expect(service.upsertProduct({ ...addProduct('Nuevo'), barcode: '999' }).barcode).toBe('999');
  });
});

describe('Fridges', () => {
  it('is optional, can be moved, and removing a fridge leaves its products without one', () => {
    const { service, store, addProduct } = createStore();
    expect(store.listFridges().map((f) => f.name)).toEqual(['Refri 1', 'Refri 2', 'Refri 3']);
    const product = addProduct();
    expect(product.fridgeId).toBeNull();

    const fourth = store.saveFridge({ name: 'Hielera de la entrada' });
    store.setProductFridge(product.id, fourth.id);
    expect(service.listProducts()[0]?.fridgeName).toBe('Hielera de la entrada');

    // Saving the product from a screen that does not mention fridges must not lose it.
    const { fridgeId: _fridge, icon: _icon, ...withoutFridge } = service.listProducts()[0]!;
    expect(service.upsertProduct(withoutFridge).fridgeId).toBe(fourth.id);

    expect(() => store.saveFridge({ name: 'refri 1' })).toThrow('already exists');
    store.archiveFridge(fourth.id);
    expect(service.listProducts()[0]?.fridgeId).toBeNull();
    expect(store.listFridges()).toHaveLength(3);
  });
});

describe('Stock log', () => {
  it('records entries and exits by itself, newest first, one line per event', () => {
    const { service, store, addProduct, buy, worker, advanceMinutes } = createStore();
    const supplier = service.createSupplier('Mar del Pacífico', null);
    const product = addProduct();
    service.receivePurchase({
      supplierId: supplier.id,
      lines: [{ productId: product.id, qtyMilli: 2000, costTotalCents: 100 }],
    });
    advanceMinutes(5);
    buy(product.id, 5000);
    advanceMinutes(5);
    // Takes 2 kg from the first batch and 1 kg from the second: still one event.
    service.adjustInventory({
      productId: product.id,
      qtyDeltaMilli: -3000,
      reason: 'home_use',
      workerId: worker.id,
    });

    const log = store.listStockMovements(10);
    expect(log.map((m) => [m.kind, m.qtyMilli, m.remainingMilli])).toEqual([
      ['home_use', 3000, null],
      ['purchase', 5000, 4000],
      ['purchase', 2000, 0],
    ]);
    expect(log[0]?.workerName).toBe('Mari');
    expect(log[2]?.supplierName).toBe('Mar del Pacífico');
    expect(log[2]?.at).toBe('2026-11-10T15:00:00.000Z');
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
    service.voidSale({ saleId: sale.id, reason: 'Error', workerId: worker.id, pin: '1234' });

    expect(service.listCashCuts().find((c) => c.id === monday.id)?.differenceCents).toBe(0);
    expect(service.getActiveCashCut()?.expectedCashCents).toBe(30_000); // $200 went back out today
  });

  it('reports profit only for the chosen period', async () => {
    const { service, addProduct, buy, sell, worker, clock, advanceMinutes } = createStore();
    const product = addProduct();
    buy(product.id);
    await sell(product.id, 1000);
    advanceMinutes(24 * 60);
    const today = clock.nowIso();
    await sell(product.id, 2000);

    const report = (fromIso: string | null, toIso: string | null) =>
      service.getProfitReport('1234', worker.id, { fromIso, toIso }).totalRevenueCents;
    expect(report(null, null)).toBe(60_000);
    expect(report(today, null)).toBe(40_000);
    expect(report(null, today)).toBe(20_000);
    expect(service.listSalesInRange(today, '2026-12-31T00:00:00.000Z')).toHaveLength(1);
  });
});

describe('Getting the store ready', () => {
  it('clears the sample data once, keeping people, categories, fridges and the PIN', async () => {
    const { service, store } = createPosRuntime(':memory:');
    const worker = service.listWorkers()[0]!;
    const cart = service.listCarts()[0]!;
    const product = service.listProducts().find((p) => p.baseUnit === 'kg')!;
    const { totalCents } = service.upsertCartItem(cart.id, product.id, null, 1000);
    const { sale } = await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'cash', amountCents: totalCents }],
    });
    service.voidSale({ saleId: sale.id, reason: 'x', workerId: worker.id, pin: '1234' });
    service.addCashMovement({ direction: 'in', amountCents: 1, concept: 'x', workerId: worker.id });
    expect(store.getDemoDataStatus()).toEqual({ present: true, salesCount: 1 });

    expect(() => store.clearDemoData(worker.id, '9999')).toThrow(PinAuthorizationError);
    store.clearDemoData(worker.id, '1234');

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
    expect(store.listFridges()).toHaveLength(3);
    expect(store.getDemoDataStatus().present).toBe(false);
    expect(() => store.clearDemoData(worker.id, '1234')).toThrow('no sample data');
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

  it('changes the PIN only with the current one, and locks after repeated failures', () => {
    const { store } = createStore();
    expect(store.changeManagerPin('0000', '5678')).toBe(false);
    expect(store.changeManagerPin('1234', '5678')).toBe(true);
    expect(store.changeManagerPin('1234', '9999')).toBe(false);
    for (let i = 0; i < 3; i++) expect(store.changeManagerPin('1234', '9999')).toBe(false);
    expect(() => store.changeManagerPin('1234', '9999')).toThrow('locked'); // fifth failure
    expect(() => store.changeManagerPin('5678', '9999')).toThrow('locked'); // even with the right one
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
