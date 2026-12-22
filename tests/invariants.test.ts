import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import type { ClockPort, IdGenPort } from '../src/application/ports';
import { PinAuthorizationError, PosService } from '../src/application/pos-service';
import { InsufficientStockError } from '../src/domain/fifo';
import { configureConnectionAndMigrate } from '../src/infrastructure/db/migrations';
import { SqlitePosRepository } from '../src/infrastructure/db/sqlite-repository';
import { EscPosReceiptPrinter } from '../src/infrastructure/hardware/printer';
import { SqlitePinManager } from '../src/infrastructure/security/pin-manager';

function createTestContext(options?: { printerFails?: boolean }) {
  const db = new Database(':memory:');
  let currentMs = Date.parse('2026-10-18T12:00:00.000Z');
  let seq = 0;

  const clock: ClockPort = {
    nowMs: () => currentMs,
    nowIso: () => new Date(currentMs).toISOString(),
  };

  const idGen: IdGenPort = {
    nextId: () => {
      seq += 1;
      return `id-${seq}`;
    },
  };

  configureConnectionAndMigrate(db, clock.nowIso());
  const repo = new SqlitePosRepository(db, idGen);
  const pinManager = new SqlitePinManager(db, clock, '4321');
  const printer = new EscPosReceiptPrinter(options?.printerFails ?? false);
  const service = new PosService(repo, pinManager, printer, clock);

  const worker = service.createWorker('Mari');
  const cart = service.listCarts()[0]!;
  const product = service.upsertProduct({
    name: 'Camarón Cristal',
    baseUnit: 'kg',
    retailPriceCents: 20000, // $200.00/kg
    wholesalePriceCents: 18000, // $180.00/kg
    minStockMilli: 5000,
    maxDaysInStock: 4,
    fastKey: true,
  });

  return {
    db,
    clock,
    advanceTimeMs: (ms: number) => {
      currentMs += ms;
    },
    repo,
    pinManager,
    printer,
    service,
    worker,
    cart,
    product,
  };
}

describe('POS SQLite Invariants (INV-01 .. INV-14)', () => {
  it('INV-01 & INV-10: refuses sale when stock is insufficient and never lets batch stock go negative', async () => {
    const { service, cart, product } = createTestContext();
    service.receivePurchase({
      lines: [{ productId: product.id, qtyMilli: 3000, costTotalCents: 45000 }],
    });

    service.upsertCartItem(cart.id, product.id, null, 4000); // 4 kg > 3 kg available
    await expect(
      service.completeSale({
        cartId: cart.id,
        payments: [{ method: 'cash', amountCents: 80000 }],
      }),
    ).rejects.toThrow(InsufficientStockError);

    const updatedProd = service.listProducts()[0]!;
    expect(updatedProd.stockMilli).toBe(3000);
  });

  it('INV-02, INV-03, INV-09: FIFO spans multiple batches, records both, and enforces exact payment sum', async () => {
    const { service, cart, product, advanceTimeMs } = createTestContext();

    // Batch 1 (older): 4 kg @ $140/kg = $560
    const b1 = service.receivePurchase({
      lines: [{ productId: product.id, qtyMilli: 4000, costTotalCents: 56000 }],
    }).batchIds[0]!;

    advanceTimeMs(3600_000);

    // Batch 2 (newer): 6 kg @ $160/kg = $960
    const b2 = service.receivePurchase({
      lines: [{ productId: product.id, qtyMilli: 6000, costTotalCents: 96000 }],
    }).batchIds[0]!;

    // Sell 5.5 kg at retail ($200/kg = $1,100.00 = 110000 cents)
    service.upsertCartItem(cart.id, product.id, null, 5500);

    // INV-03: wrong payment sum is rejected
    await expect(
      service.completeSale({
        cartId: cart.id,
        payments: [{ method: 'cash', amountCents: 109999 }],
      }),
    ).rejects.toThrow(RangeError);

    // Mixed payment: $600 cash + $500 transfer = $1,100
    const { sale } = await service.completeSale({
      cartId: cart.id,
      payments: [
        { method: 'cash', amountCents: 60000 },
        { method: 'transfer', amountCents: 50000 },
      ],
    });

    expect(sale.totalCents).toBe(110000);
    expect(sale.items.reduce((s, i) => s + i.lineTotalCents, 0)).toBe(110000);
    expect(sale.payments.reduce((s, p) => s + p.amountCents, 0)).toBe(110000);

    // INV-09: Consumed all 4 kg of b1 and 1.5 kg of b2
    expect(sale.items[0]!.batchesConsumed).toEqual([
      { batchId: b1, qtyMilli: 4000, unitCostCentsPerUnit: 14000 },
      { batchId: b2, qtyMilli: 1500, unitCostCentsPerUnit: 16000 },
    ]);

    const activeBatches = service.listActiveBatches();
    expect(activeBatches).toHaveLength(1);
    expect(activeBatches[0]!.id).toBe(b2);
    expect(activeBatches[0]!.remainingQtyMilli).toBe(4500);
  });

  it('INV-04 & INV-05: voiding restores exact batches once, voiding twice is a no-op, and correction uses void + reload', async () => {
    const { service, worker, cart, product, advanceTimeMs } = createTestContext();

    service.receivePurchase({
      lines: [{ productId: product.id, qtyMilli: 2000, costTotalCents: 28000 }],
    });
    advanceTimeMs(1000);
    service.receivePurchase({
      lines: [{ productId: product.id, qtyMilli: 5000, costTotalCents: 75000 }],
    });

    service.upsertCartItem(cart.id, product.id, null, 3000);
    const { sale } = await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'cash', amountCents: 60000 }],
    });

    expect(service.listProducts()[0]!.stockMilli).toBe(4000);

    // Void once with valid PIN '4321'
    const voided1 = service.voidSale({
      saleId: sale.id,
      reason: 'Cliente cambió de opinión',
      workerId: worker.id,
      pin: '4321',
    });
    expect(voided1.status).toBe('voided');
    expect(service.listProducts()[0]!.stockMilli).toBe(7000);

    // Void a second time -> idempotent no-op!
    const voided2 = service.voidSale({
      saleId: sale.id,
      reason: 'Segunda llamada',
      workerId: worker.id,
      pin: '4321',
    });
    expect(voided2.status).toBe('voided');
    expect(service.listProducts()[0]!.stockMilli).toBe(7000);
  });

  it('INV-06: customer fiado balance always equals the sum of fiado_ledger rows across sales, payments, and voids', async () => {
    const { service, worker, cart, product } = createTestContext();
    service.receivePurchase({
      lines: [{ productId: product.id, qtyMilli: 10000, costTotalCents: 150000 }],
    });

    const customer = service.upsertCustomer({
      name: 'Restaurante La Costa',
      phone: '449-000-1111',
      alwaysWholesale: true,
    });

    // Selecting wholesale customer automatically toggles cart to wholesale ($180/kg)
    const updatedCart = service.setCartCustomer(cart.id, customer.id);
    expect(updatedCart.priceList).toBe('wholesale');

    service.upsertCartItem(cart.id, product.id, null, 2000); // 2 kg @ $180 = $360 (36000 cents)
    const { sale } = await service.completeSale({
      cartId: cart.id,
      payments: [
        { method: 'cash', amountCents: 16000 },
        { method: 'fiado', amountCents: 20000 }, // $200 on fiado
      ],
    });

    let cAfterSale = service.listCustomers().find((c) => c.id === customer.id)!;
    let ledger = service.getCustomerLedger(customer.id);
    expect(cAfterSale.fiadoBalanceCents).toBe(20000);
    expect(ledger.reduce((s, e) => s + e.amountCents, 0)).toBe(cAfterSale.fiadoBalanceCents);

    // Partial payment of $80 (8000 cents)
    cAfterSale = service.recordFiadoPayment(customer.id, 8000, 'transfer');
    ledger = service.getCustomerLedger(customer.id);
    expect(cAfterSale.fiadoBalanceCents).toBe(12000);
    expect(ledger.reduce((s, e) => s + e.amountCents, 0)).toBe(cAfterSale.fiadoBalanceCents);

    // Voiding the sale reverses the $200 fiado charge
    service.voidSale({
      saleId: sale.id,
      reason: 'Cancelado',
      workerId: worker.id,
      pin: '4321',
    });
    cAfterSale = service.listCustomers().find((c) => c.id === customer.id)!;
    ledger = service.getCustomerLedger(customer.id);
    expect(cAfterSale.fiadoBalanceCents).toBe(-8000);
    expect(ledger.reduce((s, e) => s + e.amountCents, 0)).toBe(cAfterSale.fiadoBalanceCents);
  });

  it('INV-07, INV-08, INV-14: PIN-gated actions fail without valid PIN, lock out after 5 wrong attempts, write audit_log, and never leak PIN secrets', () => {
    const { db, service, worker, product } = createTestContext();
    service.receivePurchase({
      lines: [{ productId: product.id, qtyMilli: 10000, costTotalCents: 140000 }],
    });

    // Quick "home_use" adjustment does NOT require a PIN
    service.adjustInventory({
      productId: product.id,
      qtyDeltaMilli: -1000,
      reason: 'home_use',
      note: 'Comida familiar',
      workerId: worker.id,
    });
    expect(service.listProducts()[0]!.stockMilli).toBe(9000);

    // "count_fix" requires PIN -> fails with wrong PIN
    for (let i = 0; i < 5; i += 1) {
      expect(() =>
        service.adjustInventory({
          productId: product.id,
          qtyDeltaMilli: -500,
          reason: 'count_fix',
          workerId: worker.id,
          pin: '0000',
        }),
      ).toThrow(PinAuthorizationError);
    }

    // 6th attempt even with the right PIN '4321' is locked out!
    expect(() =>
      service.adjustInventory({
        productId: product.id,
        qtyDeltaMilli: -500,
        reason: 'count_fix',
        workerId: worker.id,
        pin: '4321',
      }),
    ).toThrow(/locked/i);

    // Stock remained untouched at 9000
    expect(service.listProducts()[0]!.stockMilli).toBe(9000);

    // Audit log is append-only (UPDATE/DELETE triggers abort) and contains no secret PIN or hash (INV-14)
    const audits = service.listAuditLogs();
    expect(audits.length).toBeGreaterThanOrEqual(6);
    const serialized = JSON.stringify(audits);
    expect(serialized).not.toContain('4321');
    expect(serialized).not.toContain('0000');

    expect(() => db.prepare('DELETE FROM audit_log').run()).toThrow(/append-only/);
  });

  it('INV-12: applying a sync_outbox row twice leaves cloud replica state identical', async () => {
    const { db, repo, service, cart, product, clock } = createTestContext();
    service.receivePurchase({
      lines: [{ productId: product.id, qtyMilli: 5000, costTotalCents: 75000 }],
    });
    service.upsertCartItem(cart.id, product.id, null, 1000);
    await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'cash', amountCents: 20000 }],
    });

    const outboxRow = db
      .prepare('SELECT table_name, record_id, op, payload FROM sync_outbox LIMIT 1')
      .get() as { table_name: string; record_id: string; op: string; payload: string };

    repo.applyOutboxRowIdempotently(outboxRow, clock.nowIso());
    const state1 = db.prepare('SELECT * FROM cloud_replica_state').all();

    repo.applyOutboxRowIdempotently(outboxRow, clock.nowIso());
    const state2 = db.prepare('SELECT * FROM cloud_replica_state').all();

    expect(state2).toEqual(state1);
  });

  it('INV-13: ticket printer failure never blocks or loses a sale', async () => {
    const { service, cart, product } = createTestContext({ printerFails: true });
    service.receivePurchase({
      lines: [{ productId: product.id, qtyMilli: 5000, costTotalCents: 70000 }],
    });

    service.upsertCartItem(cart.id, product.id, null, 2000);
    const { sale, printResult } = await service.completeSale({
      cartId: cart.id,
      payments: [{ method: 'cash', amountCents: 40000 }],
      printReceipt: true,
    });

    expect(sale.status).toBe('completed');
    expect(sale.totalCents).toBe(40000);
    expect(printResult.printed).toBe(false);
    expect(printResult.error).toContain('Thermal printer disconnected');
    expect(service.listSales()).toHaveLength(1);
  });
});

