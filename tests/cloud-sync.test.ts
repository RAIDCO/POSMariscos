import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  compactOutbox,
  syncPendingOutboxWithCloud,
} from '../src/infrastructure/db/repos/cloud-sync-repo';
import { startAutoSync } from '../src/main/auto-sync';
import { connectedStore, recordingFetch, URL_A } from './cloud-helpers';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('What gets uploaded', () => {
  it('uploads everything the store does: sales with items and payments, fiado, cuts, stock, customers', async () => {
    const s = connectedStore();
    const product = s.addProduct();
    s.buy(product.id);
    const customer = s.service.upsertCustomer({ name: 'Rosa', phone: null, alwaysWholesale: false });
    s.service.openCashCut(s.worker.id, 0);
    s.service.setCartCustomer(s.cart.id, customer.id);
    s.service.upsertCartItem(s.cart.id, product.id, null, 1000);
    await s.service.completeSale({ cartId: s.cart.id, payments: [{ method: 'fiado', amountCents: 20_000 }] });
    s.service.adjustInventory({ productId: product.id, qtyDeltaMilli: -500, reason: 'shrinkage', workerId: s.worker.id });
    await s.configure();

    const { sent, fetchFn } = recordingFetch();
    const res = await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), fetchFn);

    const tables = new Set(sent.flatMap((r) => r.body.map((e) => e.table_name)));
    for (const table of ['sales', 'sale_items', 'payments', 'fiado_ledger', 'customers', 'cash_cuts', 'batches', 'inventory_adjustments', 'products', 'fridges']) {
      expect(tables, table).toContain(table);
    }
    expect(sent.flatMap((r) => r.body).find((e) => e.table_name === 'sales')?.payload).toMatchObject({ folio: 1, total_cents: 20_000 });
    expect(res.mode).toBe('supabase_live');
    expect(s.pending()).toBe(0);
  });

  it('never sends the PIN, the cloud login or other settings', async () => {
    const s = connectedStore();
    await s.configure({ email: 'caja@tienda.mx', password: 'secreto-123' });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }))));
    const { sent, fetchFn } = recordingFetch();
    // Sign-in goes through the same function, so look only at the data requests.
    const signingFetch: typeof fetch = (input, init) =>
      String(input).includes('/auth/') ? fetch(input, init) : fetchFn(input, init);
    await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), signingFetch);
    const everything = JSON.stringify(sent.map((r) => r.body));
    expect(sent.length).toBeGreaterThan(0);
    expect(everything).not.toMatch(/secreto-123|pin_hash|"settings","record_id":"manager/);
    expect(new Set(sent.flatMap((r) => r.body.map((e) => e.table_name)))).not.toContain('settings');
  });

  it('sends a record that changed many times only once, with its latest version', async () => {
    const s = connectedStore();
    const product = s.addProduct('Uno');
    s.service.upsertProduct({ ...product, name: 'Dos' });
    s.service.upsertProduct({ ...product, name: 'Tres' });
    await s.configure();
    const { sent, fetchFn } = recordingFetch();
    await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), fetchFn);

    const keys = sent.flatMap((r) => r.body.map((e) => `${e.table_name}/${e.record_id}`));
    expect(new Set(keys).size).toBe(keys.length);
    const events = sent.flatMap((r) => r.body).filter((e) => e.record_id === product.id);
    expect(events.map((e) => e.payload['name'])).toEqual(['Tres']);
  });

  it('tells the cloud when a record no longer exists', async () => {
    const s = connectedStore();
    s.db.prepare(`INSERT INTO suppliers (id, name, updated_at) VALUES ('sup-x', 'X', 'x')`).run();
    s.db.prepare(`DELETE FROM suppliers WHERE id = 'sup-x'`).run();
    await s.configure();
    const { sent, fetchFn } = recordingFetch();
    await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), fetchFn);
    const event = sent.flatMap((r) => r.body).find((e) => e.record_id === 'sup-x');
    expect(event).toMatchObject({ op: 'DELETE', payload: {} });
  });

  it('splits a long history into several requests', async () => {
    const s = connectedStore();
    for (let i = 0; i < 700; i++) {
      s.service.upsertCustomer({ name: `Cliente ${i}`, alwaysWholesale: false });
    }
    await s.configure();
    const { sent, fetchFn } = recordingFetch();
    const res = await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), fetchFn);
    expect(sent.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...sent.map((r) => r.body.length))).toBeLessThanOrEqual(300);
    expect(res.syncedCount).toBeGreaterThan(700);
    expect(s.pending()).toBe(0);
  });
});

describe('When it uploads', () => {
  it('without a cloud nothing is sent nor marked, and all of it goes up once connected', async () => {
    const s = connectedStore();
    const product = s.addProduct();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const before = s.pending();
    expect(await s.service.syncPendingOutbox()).toEqual({ syncedCount: 0, mode: 'not_configured' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(s.pending()).toBe(before);

    await s.configure();
    const { sent, fetchFn } = recordingFetch();
    vi.stubGlobal('fetch', fetchFn);
    await s.service.syncPendingOutbox();
    expect(sent.flatMap((r) => r.body.map((e) => e.record_id))).toContain(product.id);
    expect(sent[0]?.url).toBe(`${URL_A}/rest/v1/pos_cloud_events?on_conflict=table_name,record_id`);
    expect(sent[0]?.headers['Prefer']).toContain('resolution=merge-duplicates');
  });

  it('keeps everything pending, with the reason, when there is no internet', async () => {
    const s = connectedStore();
    const product = s.addProduct();
    await s.configure();
    const offline: typeof fetch = () => Promise.reject(new Error('Network unreachable'));
    const res = await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), offline);
    expect(res.syncedCount).toBe(0);
    expect(res.error).toContain('Network unreachable');
    expect(s.pendingOf(product.id)).toBe(1);
    const row = s.db.prepare('SELECT retry_count, last_error FROM sync_outbox WHERE record_id = ?').get(product.id);
    expect(row).toMatchObject({ retry_count: 1, last_error: res.error });
    expect(s.service.getHealthStatus().cloudSync?.lastSyncError).toBe(res.error);
  });

  it('does not lose a change made while the upload was travelling', async () => {
    const s = connectedStore();
    const product = s.addProduct('Antes');
    await s.configure();
    let changed = false;
    const { fetchFn } = recordingFetch(() => {
      if (changed) return;
      changed = true;
      s.service.upsertProduct({ ...product, name: 'Durante' });
    });
    await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), fetchFn);
    expect(s.pendingOf(product.id)).toBe(1);

    const second = recordingFetch();
    await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), second.fetchFn);
    expect(second.sent[0]?.body.find((e) => e.record_id === product.id)?.payload['name']).toBe('Durante');
  });

  it('the timer and the button never upload at the same time', async () => {
    const s = connectedStore();
    await s.configure();
    const { sent, fetchFn } = recordingFetch();
    const both = await Promise.all([
      syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), fetchFn),
      syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), fetchFn),
    ]);
    expect(sent).toHaveLength(1);
    expect(both[0]).toEqual(both[1]);
  });

  it('uploads the whole history again when the project changes', async () => {
    const s = connectedStore();
    const product = s.addProduct();
    await s.configure();
    await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), recordingFetch().fetchFn);
    await s.configure();
    expect(s.pendingOf(product.id)).toBe(0); // same project: nothing to repeat
    await s.configure({ supabaseUrl: 'https://tienda-b.supabase.co' });
    expect(s.pendingOf(product.id)).toBe(1);

    await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), recordingFetch().fetchFn);
    await s.configure({ supabaseUrl: null });
    await s.configure({ supabaseUrl: 'https://tienda-c.supabase.co' });
    expect(s.pendingOf(product.id)).toBe(1); // also when it was disconnected in between
  });

  it('runs by itself every minute, only when there is a cloud and something pending', async () => {
    const run = vi.fn(async () => ({ syncedCount: 1, mode: 'supabase_live' as const }));
    let configured = false;
    vi.useFakeTimers();
    const stop = startAutoSync({
      service: {
        getHealthStatus: () => ({ pendingOutboxCount: 1, cloudSync: { configured } }),
        syncPendingOutbox: run,
      } as never,
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).not.toHaveBeenCalled();
    configured = true;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(run).toHaveBeenCalledTimes(2);
    stop();
  });

  it('keeps the queue small while there is no cloud, without losing any record', () => {
    const s = connectedStore();
    const product = s.addProduct();
    for (let i = 0; i < 20; i++) s.service.upsertProduct({ ...product, name: `N${i}` });
    const before = s.pending();
    compactOutbox(s.ctx);
    expect(s.pendingOf(product.id)).toBe(1);
    expect(s.pending()).toBe(before);
  });
});
