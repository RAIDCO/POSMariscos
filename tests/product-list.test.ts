import { describe, expect, it } from 'vitest';
import { PinAuthorizationError } from '../src/application/pos-service';
import { knownIcon } from '../src/domain/product-icons';
import {
  listedProductId,
  loadProductListOnce,
  PRODUCT_LIST,
} from '../src/infrastructure/db/repos/product-list-repo';
import { createPosRuntime, dispatchPosMethod } from '../src/main/dispatcher';
import { createStore } from './helpers';

const PHOTO = 'data:image/webp;base64,UklGRg==';

describe('The product list of the shop', () => {
  const all = PRODUCT_LIST.flatMap((c) => c.products);

  it('has every product once, with a price that makes sense and a drawing that exists', () => {
    expect(all).toHaveLength(222);
    expect(new Set(all.map(([name]) => listedProductId(name))).size).toBe(222);
    for (const [name, unit, pesos, icon] of all) {
      expect(name.trim()).toBe(name);
      expect(['kg', 'piece']).toContain(unit);
      expect(pesos === null || (Number.isInteger(pesos) && pesos > 0)).toBe(true);
      expect(knownIcon(icon), name).toBe(icon);
    }
  });

  it('is loaded once: what the shop changes or removes never comes back', () => {
    const { ctx, clock, service, store, worker, addProduct } = createStore();
    addProduct('Huachinango'); // already there, written by hand
    expect(loadProductListOnce(ctx, clock.nowIso())).toBe(221);

    const mojarra = service.listProducts().find((p) => p.name === 'Mojarra')!;
    expect(mojarra).toMatchObject({ retailPriceCents: 7500, baseUnit: 'kg', icon: 'mojarra' });
    expect(mojarra.isLowStockAlert).toBe(false); // nobody has counted it
    store.archiveProduct(mojarra.id, worker.id, '1234');

    expect(loadProductListOnce(ctx, clock.nowIso())).toBe(0);
    expect(service.listProducts()).toHaveLength(221);
  });
});

describe('Selling a product for the first time', () => {
  const listed = () => {
    const store = createStore();
    loadProductListOnce(store.ctx, store.clock.nowIso());
    const find = (name: string) => store.service.listProducts().find((p) => p.name === name)!;
    return { ...store, find };
  };

  it('asks for the price and the count once, without PIN, and then it sells', async () => {
    const { store, service, worker, find, sell } = listed();
    const basa = find('Filete basa');
    expect(basa.retailPriceCents).toBe(0);

    const input = { productId: basa.id, workerId: worker.id };
    const ready = store.prepareProduct({ ...input, priceCents: 9500, stockMilli: 8000 });
    expect(ready).toMatchObject({
      retailPriceCents: 9500,
      wholesalePriceCents: 9500,
      stockMilli: 8000,
    });
    expect((await sell(basa.id, 2000)).totalCents).toBe(19_000);
    expect(service.listAuditLogs().some((a) => a.action === 'first_price')).toBe(true);

    // From here on it is a normal product: the price takes the PIN and the count too.
    expect(() => store.prepareProduct({ ...input, priceCents: 100 })).toThrow(
      'already has a price',
    );
    expect(() => store.prepareProduct({ ...input, stockMilli: 100 })).toThrow('already counted');
    expect(find('Filete basa')).toMatchObject({ retailPriceCents: 9500, stockMilli: 6000 });
  });

  it('is never charged at zero pesos', async () => {
    const { service, cart, buy, find } = listed();
    const basa = find('Filete basa');
    buy(basa.id);
    service.upsertCartItem(cart.id, basa.id, null, 1000);
    await expect(
      service.completeSale({
        cartId: cart.id,
        payments: [{ method: 'cash', amountCents: 1 }],
        printReceipt: false,
      }),
    ).rejects.toThrow('Product has no price: Filete basa');
  });

  it('takes its first price from the product form too, but not the second', () => {
    const { service, find } = listed();
    const save = (retailPriceCents: number) =>
      service.upsertProduct({
        ...find('Filete basa'),
        retailPriceCents,
        wholesalePriceCents: retailPriceCents,
      });
    expect(save(9000).retailPriceCents).toBe(9000);
    expect(() => save(8000)).toThrow(PinAuthorizationError);
  });
});

describe('Product photos', () => {
  it('travel apart from the product, and can be changed and taken away', async () => {
    const runtime = createPosRuntime(':memory:');
    const call = <T>(method: string, ...args: unknown[]) =>
      dispatchPosMethod(runtime, method, args) as Promise<T>;
    const { service, db } = runtime;
    const product = service.listProducts()[0]!;
    const queued = () =>
      (db.prepare('SELECT COUNT(*) AS c FROM sync_outbox').get() as { c: number }).c;

    expect(product.photoAt).toBeNull();
    const saved = service.upsertProduct({ ...product, photo: PHOTO });
    expect(saved.photoAt).not.toBeNull();
    expect(JSON.stringify(service.listProducts())).not.toContain(PHOTO);
    expect(await call('getProductPhotos', [product.id, 'nobody'])).toEqual({ [product.id]: PHOTO });

    // Saving something else leaves the photo alone.
    const before = queued();
    expect(service.upsertProduct({ ...product, minStockMilli: 5 }).photoAt).toBe(saved.photoAt);
    expect(queued()).toBeGreaterThan(before);
    expect(service.upsertProduct({ ...product, photo: null }).photoAt).toBeNull();
    expect(await call('getProductPhotos', [product.id])).toEqual({});
  });

  it('must be a small picture', async () => {
    const runtime = createPosRuntime(':memory:');
    const product = runtime.service.listProducts()[0]!;
    for (const photo of ['https://example.com/a.png', 'data:text/html;base64,AAAA', `${PHOTO}"`]) {
      await expect(
        dispatchPosMethod(runtime, 'upsertProduct', [{ ...product, photo }]),
      ).rejects.toThrow();
    }
  });
});
