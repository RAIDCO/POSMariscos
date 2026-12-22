import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ClockPort, IdGenPort } from '../src/application/ports';
import { PosService } from '../src/application/pos-service';
import { configureConnectionAndMigrate } from '../src/infrastructure/db/migrations';
import {
  type DbContext,
  enqueueOutbox,
  syncPendingOutboxWithCloud,
} from '../src/infrastructure/db/repos/outbox-audit-helper';
import { SqlitePosRepository } from '../src/infrastructure/db/sqlite-repository';
import { EscPosReceiptPrinter } from '../src/infrastructure/hardware/printer';
import { SqlitePinManager } from '../src/infrastructure/security/pin-manager';

function setup() {
  const db = new Database(':memory:');
  const nowIso = '2026-11-02T18:00:00.000Z';
  let seq = 0;
  const clock: ClockPort = { nowIso: () => nowIso, nowMs: () => Date.parse(nowIso) };
  const idGen: IdGenPort = { nextId: () => `wiring-${++seq}` };
  configureConnectionAndMigrate(db, nowIso);
  const repo = new SqlitePosRepository(db, idGen);
  const service = new PosService(repo, new SqlitePinManager(db, clock, '1234'), new EscPosReceiptPrinter(false), clock);
  const worker = service.createWorker('Mari');
  const ctx: DbContext = { db, idGen, terminalId: 'term-caja-1', terminalName: 'Caja Principal - Mariscos' };
  const statusOf = (recordId: string) =>
    (db.prepare('SELECT status FROM sync_outbox WHERE record_id = ?').get(recordId) as { status: string }).status;
  const configure = () =>
    service.configureCloudSync({
      supabaseUrl: 'https://mariscos-ags.supabase.co',
      supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.anonKey5678',
      workerId: worker.id,
      pin: '1234',
    });
  return { db, ctx, service, nowIso, statusOf, configure };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Cloud sync wiring (the "Subir ahora" button)', () => {
  it('sends pending rows to Supabase through PosService when the cloud is configured', async () => {
    const { ctx, service, nowIso, statusOf, configure } = setup();
    configure();
    enqueueOutbox(ctx, 'sales', 'sale-201', 'UPSERT', { folio: 201 }, nowIso);

    const fetchMock = vi.fn(async () => new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await service.syncPendingOutbox();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0 as never])).toContain('/rest/v1/pos_cloud_events');
    expect(res).toEqual({ syncedCount: 1, mode: 'supabase_live' });
    expect(statusOf('sale-201')).toBe('synced');
  });

  it('keeps rows pending and reports the error when Supabase is unreachable', async () => {
    const { ctx, service, nowIso, statusOf, configure } = setup();
    configure();
    enqueueOutbox(ctx, 'sales', 'sale-202', 'UPSERT', { folio: 202 }, nowIso);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('Network unreachable'))));

    const res = await service.syncPendingOutbox();

    expect(res.syncedCount).toBe(0);
    expect(res.error).toContain('Network unreachable');
    expect(statusOf('sale-202')).toBe('pending');
  });

  it('uses the local replica, without any network call, when no cloud is configured', async () => {
    const { ctx, service, nowIso, statusOf } = setup();
    enqueueOutbox(ctx, 'sales', 'sale-203', 'UPSERT', { folio: 203 }, nowIso);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await service.syncPendingOutbox();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(res).toEqual({ syncedCount: 1, mode: 'local_replica' });
    expect(statusOf('sale-203')).toBe('synced');
  });

  it('does not mark a sale as synced if it was recorded while the upload was in flight', async () => {
    const { ctx, nowIso, statusOf, configure } = setup();
    configure();
    enqueueOutbox(ctx, 'sales', 'sale-before', 'UPSERT', { folio: 1 }, nowIso);

    const sentRecordIds: string[] = [];
    const slowFetch: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { record_id: string }[];
      sentRecordIds.push(...body.map((r) => r.record_id));
      // A worker cobra another sale while the request is still travelling.
      enqueueOutbox(ctx, 'sales', 'sale-during', 'UPSERT', { folio: 2 }, nowIso);
      return new Response(null, { status: 201 });
    };

    const res = await syncPendingOutboxWithCloud(ctx, nowIso, slowFetch);

    expect(sentRecordIds).toEqual(['sale-before']);
    expect(res.syncedCount).toBe(1);
    expect(statusOf('sale-before')).toBe('synced');
    expect(statusOf('sale-during')).toBe('pending');
  });
});
