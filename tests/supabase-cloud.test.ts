import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncPendingOutboxWithCloud } from '../src/infrastructure/db/repos/cloud-sync-repo';
import { createStore } from './helpers';

/**
 * Runs the real files of supabase/migrations on a real Postgres (in memory) and uploads a real
 * store to it, so a broken migration or permission shows up here and not in the shop.
 */
const OWNER = '11111111-1111-1111-1111-111111111111';
const STRANGER = '22222222-2222-2222-2222-222222222222';
const MIGRATIONS_DIR = path.resolve('supabase/migrations');

let pg: PGlite;
let signedUp: unknown[];

/** The part of a Supabase project that the migrations rely on. */
const SUPABASE_BASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`;

async function asUser<T>(userId: string | null, run: () => Promise<T>): Promise<T> {
  await pg.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? '']);
  await pg.exec(`set role ${userId ? 'authenticated' : 'anon'}`);
  try {
    return await run();
  } finally {
    await pg.exec('reset role');
  }
}

/** Does what Supabase's data API does with the upload: one upsert for the whole request. */
function postgresFetch(userId: string | null): typeof fetch {
  return async (input, init) => {
    if (String(input).includes('/auth/v1/token')) return Response.json({ access_token: 'jwt' });
    try {
      await asUser(userId, () =>
        pg.query(
          `insert into public.pos_cloud_events (table_name, record_id, terminal_id, op, payload, updated_at)
           select * from jsonb_to_recordset($1::jsonb)
             as r(table_name text, record_id text, terminal_id text, op text, payload jsonb, updated_at timestamptz)
           on conflict (table_name, record_id) do update set
             terminal_id = excluded.terminal_id, op = excluded.op,
             payload = excluded.payload, updated_at = excluded.updated_at`,
          [String(init?.body)],
        ),
      );
      return new Response(null, { status: 201 });
    } catch (err) {
      const denied = /permission denied|row-level security/.test(String(err));
      return new Response(String(err), { status: denied ? 403 : 500 });
    }
  };
}

const rows = async (sql: string) => (await pg.query(sql)).rows as Record<string, unknown>[];

beforeAll(async () => {
  pg = new PGlite('memory://');
  await pg.exec(SUPABASE_BASE);
  for (const file of fs.readdirSync(MIGRATIONS_DIR).sort()) {
    await pg.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
  }
  await pg.query('insert into auth.users (id) values ($1)', [OWNER]);
  await pg.query('insert into auth.users (id) values ($1)', [STRANGER]);
  signedUp = await rows('select user_id from public.store_members');
  await pg.query('insert into public.store_members (user_id) values ($1)', [OWNER]);
}, 30_000);

afterAll(async () => {
  await pg.close();
});

describe('Supabase migrations on a real Postgres', () => {
  it('lets in only the chosen account: signing up is not enough, not even first', async () => {
    expect(signedUp).toEqual([]);
    expect(await rows('select user_id from public.store_members')).toEqual([{ user_id: OWNER }]);
  });

  it('receives a whole store and answers it through the views; repeating changes nothing (INV-12)', async () => {
    const s = createStore();
    await s.service.configureCloudSync({
      supabaseUrl: 'https://x.supabase.co',
      supabaseAnonKey: 'sb_publishable_x',
      email: 'caja@tienda.mx',
      password: 'clave',
      workerId: s.worker.id,
    });
    const product = s.addProduct('Pulpo');
    // No screen says it any more, but what is already written down still goes up.
    s.db.prepare(`UPDATE products SET fridge_id = (SELECT id FROM fridges ORDER BY sort_order LIMIT 1)`).run();
    s.buy(product.id, 10_000);
    const sale = await s.sell(product.id, 1500);
    const upload = () => syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), postgresFetch(OWNER));

    expect((await upload()).error).toBeUndefined();
    const sales = await asUser(OWNER, () => rows('select folio, status, total::float, worker from store_sales'));
    expect(sales).toEqual([{ folio: 1, status: 'completed', total: 300, worker: 'Mari' }]);
    const products = await asUser(OWNER, () => rows('select name, fridge, stock::float from store_products'));
    expect(products).toEqual([{ name: 'Pulpo', fridge: 'Refri 1', stock: 8.5 }]);
    const items = await asUser(OWNER, () => rows('select product, quantity::float, line_total::float from store_sale_items'));
    expect(items).toEqual([{ product: 'Pulpo', quantity: 1.5, line_total: 300 }]);
    for (const view of ['store_stock_entries', 'store_customers', 'store_cash_cuts']) {
      await asUser(OWNER, () => rows(`select * from ${view}`));
    }

    // A cancelled sale reaches the cloud, and re-sending the same data leaves it identical.
    s.service.voidSale({ saleId: sale.id, reason: 'Error', workerId: s.worker.id });
    await upload();
    const snapshot = await rows('select * from pos_cloud_events order by table_name, record_id');
    s.db.exec(`UPDATE sync_outbox SET status = 'pending'`);
    expect((await upload()).syncedCount).toBeGreaterThan(5);
    expect(await rows('select * from pos_cloud_events order by table_name, record_id')).toEqual(snapshot);
    const voided = await asUser(OWNER, () => rows('select status, void_reason from store_sales'));
    expect(voided).toEqual([{ status: 'voided', void_reason: 'Error' }]);
  });

  it('shows nothing to strangers and does not let them write', async () => {
    expect(await asUser(STRANGER, () => rows('select * from pos_cloud_events'))).toEqual([]);
    expect(await asUser(STRANGER, () => rows('select * from store_sales'))).toEqual([]);
    await expect(asUser(null, () => rows('select * from pos_cloud_events'))).rejects.toThrow('permission denied');
    await expect(asUser(null, () => rows('select * from store_sales'))).rejects.toThrow('permission denied');

    for (const intruder of [STRANGER, null]) {
      const s = createStore();
      await s.service.configureCloudSync({
        supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'sb_publishable_x',
        email: 'caja@tienda.mx', password: 'clave', workerId: s.worker.id,
      });
      const res = await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), postgresFetch(intruder));
      expect(res.error).toContain('no tiene permiso');
      expect(s.service.getHealthStatus().pendingOutboxCount).toBeGreaterThan(0);
    }
    await expect(
      asUser(STRANGER, () => rows(`insert into store_members (user_id) values ('${STRANGER}')`)),
    ).rejects.toThrow('permission denied');
  });
});
