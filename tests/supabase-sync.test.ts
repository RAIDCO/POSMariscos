import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import type { ClockPort, IdGenPort } from '../src/application/ports';
import { PosService } from '../src/application/pos-service';
import { configureConnectionAndMigrate } from '../src/infrastructure/db/migrations';
import {
  type DbContext,
  enqueueOutbox,
  syncPendingOutboxWithCloud,
  testCloudConnection,
} from '../src/infrastructure/db/repos/outbox-audit-helper';
import { SqlitePosRepository } from '../src/infrastructure/db/sqlite-repository';
import { EscPosReceiptPrinter } from '../src/infrastructure/hardware/printer';
import { SqlitePinManager } from '../src/infrastructure/security/pin-manager';
import { maskSecretKey } from '../src/infrastructure/sync/supabase-sync-client';

function createSyncTestSetup() {
  const db = new Database(':memory:');
  const nowIso = '2026-10-25T12:00:00.000Z';
  let seq = 0;

  const clock: ClockPort = {
    nowIso: () => nowIso,
    nowMs: () => Date.parse(nowIso),
  };
  const idGen: IdGenPort = {
    nextId: () => `sync-id-${++seq}`,
  };

  configureConnectionAndMigrate(db, nowIso);
  const repo = new SqlitePosRepository(db, idGen);
  const pinManager = new SqlitePinManager(db, clock, '1234');
  const printer = new EscPosReceiptPrinter(false);
  const service = new PosService(repo, pinManager, printer, clock);
  const worker = service.createWorker('Mari');

  const ctx: DbContext = {
    db,
    idGen,
    terminalId: 'term-caja-1',
    terminalName: 'Caja Principal - Mariscos',
  };

  return { db, ctx, service, worker, nowIso };
}

describe('Supabase Cloud Sync Engine & INV-12 / INV-14 Guarantees', () => {
  it('INV-14: masks secret API keys and never leaks raw Supabase keys in DTOs or audit_log', () => {
    const { service, worker } = createSyncTestSetup();
    const rawSecret = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.superSecretServiceRoleKey9876';

    expect(maskSecretKey(rawSecret)).toBe('eyJh••••9876');

    const status = service.configureCloudSync({
      supabaseUrl: 'https://mariscos-ags.supabase.co/',
      supabaseAnonKey: rawSecret,
      workerId: worker.id,
      pin: '1234',
    });

    expect(status.configured).toBe(true);
    expect(status.mode).toBe('supabase_live');
    expect(status.supabaseUrl).toBe('https://mariscos-ags.supabase.co');
    expect(status.maskedApiKey).toBe('eyJh••••9876');
    expect(JSON.stringify(status)).not.toContain(rawSecret);

    const audits = service.listAuditLogs();
    expect(JSON.stringify(audits)).not.toContain(rawSecret);
  });

  it('pushes pending sync_outbox rows idempotently to Supabase REST endpoint when online', async () => {
    const { db, ctx, service, worker, nowIso } = createSyncTestSetup();

    service.configureCloudSync({
      supabaseUrl: 'https://mariscos-ags.supabase.co',
      supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.liveKey1234',
      workerId: worker.id,
      pin: '1234',
    });

    enqueueOutbox(ctx, 'sales', 'sale-101', 'UPSERT', { folio: 101, totalCents: 45000 }, nowIso);

    const calls: { url: string; headers: Record<string, string>; body: unknown }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url, headers, body });
      return new Response(null, { status: 201 });
    };

    const connRes = await testCloudConnection(ctx, mockFetch);
    expect(connRes.ok).toBe(true);
    expect(connRes.mode).toBe('supabase_live');

    const syncRes = await syncPendingOutboxWithCloud(ctx, nowIso, mockFetch);
    expect(syncRes.mode).toBe('supabase_live');
    expect(syncRes.syncedCount).toBe(1);
    expect(calls[1]?.url).toBe(
      'https://mariscos-ags.supabase.co/rest/v1/pos_cloud_events?on_conflict=table_name,record_id',
    );
    expect(calls[1]?.headers['Prefer']).toContain('resolution=merge-duplicates');

    const pendingCount = (
      db.prepare(`SELECT COUNT(*) AS c FROM sync_outbox WHERE status = 'pending'`).get() as {
        c: number;
      }
    ).c;
    expect(pendingCount).toBe(0);
  });

  it('gracefully records retry_count and last_error when offline without losing outbox events', async () => {
    const { db, ctx, service, worker, nowIso } = createSyncTestSetup();

    service.configureCloudSync({
      supabaseUrl: 'https://mariscos-ags.supabase.co',
      supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.liveKey1234',
      workerId: worker.id,
      pin: '1234',
    });

    enqueueOutbox(ctx, 'sales', 'sale-offline-1', 'UPSERT', { folio: 102 }, nowIso);

    const failingFetch: typeof fetch = async () => {
      throw new Error('Network unreachable');
    };

    const syncRes = await syncPendingOutboxWithCloud(ctx, nowIso, failingFetch);
    expect(syncRes.syncedCount).toBe(0);
    expect(syncRes.error).toContain('Network unreachable');

    const row = db
      .prepare('SELECT status, retry_count, last_error FROM sync_outbox WHERE record_id = ?')
      .get('sale-offline-1') as { status: string; retry_count: number; last_error: string };

    expect(row.status).toBe('pending');
    expect(row.retry_count).toBe(1);
    expect(row.last_error).toContain('Network unreachable');
  });
});

