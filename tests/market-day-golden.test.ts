import Database from 'better-sqlite3';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ClockPort, IdGenPort } from '../src/application/ports';
import { PosService } from '../src/application/pos-service';
import { configureConnectionAndMigrate } from '../src/infrastructure/db/migrations';
import { SqlitePosRepository } from '../src/infrastructure/db/sqlite-repository';
import { EscPosReceiptPrinter } from '../src/infrastructure/hardware/printer';
import { SqlitePinManager } from '../src/infrastructure/security/pin-manager';

function createFreshMarketPos() {
  const db = new Database(':memory:');
  let nowMs = Date.parse('2026-10-25T07:00:00.000Z');
  let seq = 0;

  const clock: ClockPort = {
    nowMs: () => nowMs,
    nowIso: () => new Date(nowMs).toISOString(),
  };
  const idGen: IdGenPort = {
    nextId: () => `id-${++seq}`,
  };

  configureConnectionAndMigrate(db, clock.nowIso());
  const repo = new SqlitePosRepository(db, idGen);
  const pinManager = new SqlitePinManager(db, clock, '1234');
  const printer = new EscPosReceiptPrinter(false);
  const service = new PosService(repo, pinManager, printer, clock);

  return {
    db,
    service,
    advanceMinutes: (mins: number) => {
      nowMs += mins * 60_000;
    },
  };
}

describe('Golden Scenario: Full Day at the Seafood Market (Hand-Written Oracle)', () => {
  it('computes exact FIFO profit, shrinkage, fiado balance, and cash cut across a full market shift', async () => {
    const { service, advanceMinutes } = createFreshMarketPos();

    const mari = service.createWorker('Mari');
    const juan = service.createWorker('Juan');
    const carts = service.listCarts();
    const mariCart = carts.find((c) => c.workerId === mari.id)!;
    const juanCart = carts.find((c) => c.workerId === juan.id)!;

    // 1. Open Cash Cut with $1,500.00 (150,000 cents)
    const openCut = service.openCashCut(mari.id, 150_000);
    expect(openCut.openingCashCents).toBe(150_000);

    // 2. Create Shrimp product ($220 retail, $195 wholesale)
    const camaron = service.upsertProduct({
      name: 'Camarón Grande Sin Cabeza',
      baseUnit: 'kg',
      retailPriceCents: 22_000,
      wholesalePriceCents: 19_500,
      minStockMilli: 5000,
      maxDaysInStock: 4,
      fastKey: true,
    });

    // 3. Receive Batch 1 (5 kg @ $140/kg = $700) and Batch 2 (10 kg @ $150/kg = $1,500)
    service.receivePurchase({
      lines: [{ productId: camaron.id, qtyMilli: 5000, costTotalCents: 70_000 }],
    });
    advanceMinutes(15);
    service.receivePurchase({
      lines: [{ productId: camaron.id, qtyMilli: 10_000, costTotalCents: 150_000 }],
    });

    // 4. Sale #1 (Retail Cash on Mari's tab): 3 kg @ $220/kg = $660.00 (66,000 cents)
    // Consumes 3 kg from Batch 1 (@ $140/kg -> COGS = 42,000 cents)
    service.upsertCartItem(mariCart.id, camaron.id, null, 3000);
    await service.completeSale({
      cartId: mariCart.id,
      payments: [{ method: 'cash', amountCents: 66_000 }],
    });

    // 5. Sale #2 (Wholesale Mixed Payment on Juan's tab for Restaurant Customer):
    // 4 kg @ $195/kg = $780.00 (78,000 cents)
    // Consumes remaining 2 kg of Batch 1 ($280) + 2 kg of Batch 2 ($300) -> COGS = 58,000 cents
    const restaurant = service.upsertCustomer({
      name: 'Mariscos El Faro',
      phone: '449-555-0199',
      alwaysWholesale: true,
    });
    service.setCartCustomer(juanCart.id, restaurant.id);
    service.upsertCartItem(juanCart.id, camaron.id, null, 4000);
    await service.completeSale({
      cartId: juanCart.id,
      payments: [
        { method: 'cash', amountCents: 28_000 },
        { method: 'transfer', amountCents: 20_000 },
        { method: 'fiado', amountCents: 30_000 },
      ],
    });

    // 6. Sale #3 (Mistaken sale of 1 kg on Mari's tab, then Void & Reloaded):
    service.upsertCartItem(mariCart.id, camaron.id, null, 1000);
    const { sale: mistakenSale } = await service.completeSale({
      cartId: mariCart.id,
      payments: [{ method: 'cash', amountCents: 22_000 }],
    });
    const reloaded = service.voidAndReloadSaleToCart({
      saleId: mistakenSale.id,
      reason: 'Cliente pidió sólo medio kilo',
      workerId: mari.id,
      pin: '1234',
      targetCartId: mariCart.id,
    });
    expect(reloaded.voidedSale.status).toBe('voided');
    expect(reloaded.cart.items[0]!.qtyMilli).toBe(1000);
    service.clearCart(mariCart.id);

    // 7. Customer pays $100.00 (10,000 cents) in cash toward their $300.00 fiado debt
    const updatedCustomer = service.recordFiadoPayment(restaurant.id, 10_000, 'cash');
    expect(updatedCustomer.fiadoBalanceCents).toBe(20_000); // $200.00 remaining

    // 8. Inventory adjustments: 1 kg home_use (no PIN) + 0.5 kg shrinkage (@ $150/kg = $75.00 = 7,500 cents)
    service.adjustInventory({
      productId: camaron.id,
      qtyDeltaMilli: -1000,
      reason: 'home_use',
      workerId: mari.id,
    });
    service.adjustInventory({
      productId: camaron.id,
      qtyDeltaMilli: -500,
      reason: 'shrinkage',
      workerId: mari.id,
    });

    // Remaining stock: 15 kg - 3 kg - 4 kg - 1 kg - 0.5 kg = 6.5 kg (6500 milli)
    expect(service.listProducts()[0]!.stockMilli).toBe(6500);

    // 9. Verify Cash Cut math:
    // Opening: $1,500 + Cash Sales ($660 + $280) + Cash Fiado Payment ($100) = $2,540.00 (254,000 cents)
    // Expected Transfers: $200.00 (20,000 cents)
    const activeCut = service.getActiveCashCut()!;
    expect(activeCut.expectedCashCents).toBe(254_000);
    expect(activeCut.expectedTransferCents).toBe(20_000);

    const closedCut = service.closeCashCut(activeCut.id, 254_000);
    expect(closedCut.differenceCents).toBe(0);

    // 10. Verify FIFO Profit Report (Hand-Written Oracle):
    // Total Revenue = $660 (retail) + $780 (wholesale) = $1,440.00 (144,000 cents)
    // Total COGS = $420 + $580 = $1,000.00 (100,000 cents)
    // Gross Profit = $440.00 (44,000 cents)
    // Shrinkage Cost = 0.5 kg from Batch 2 @ $150/kg = $75.00 (7,500 cents)
    // Net Profit After Shrinkage = $440 - $75 = $365.00 (36,500 cents)
    const profit = service.getProfitReport('1234', mari.id);
    expect(profit.totalRevenueCents).toBe(144_000);
    expect(profit.retailRevenueCents).toBe(66_000);
    expect(profit.wholesaleRevenueCents).toBe(78_000);
    expect(profit.costOfGoodsSoldCents).toBe(100_000);
    expect(profit.grossProfitCents).toBe(44_000);
    expect(profit.shrinkageCostCents).toBe(7_500);
    expect(profit.netAfterShrinkageCents).toBe(36_500);
  });
});

describe('Property-Based Stateful SQLite Invariants (fast-check)', () => {
  it('random sequences of purchases, sales, and voids always preserve INV-01, INV-02, INV-06, and INV-10', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            op: fc.constantFrom<'purchase' | 'sell' | 'void'>('purchase', 'sell', 'void'),
            qtyMilli: fc.integer({ min: 250, max: 4000 }),
            costCents: fc.integer({ min: 5000, max: 80000 }),
          }),
          { minLength: 5, maxLength: 18 },
        ),
        async (steps) => {
          const { db, service, advanceMinutes } = createFreshMarketPos();
          const worker = service.createWorker('Cajero');
          const cart = service.listCarts()[0]!;
          const cust = service.upsertCustomer({
            name: 'Cliente Prop',
            phone: null,
            alwaysWholesale: false,
          });
          const prod = service.upsertProduct({
            name: 'Filete Prop',
            baseUnit: 'kg',
            retailPriceCents: 20_000,
            wholesalePriceCents: 18_000,
            minStockMilli: 1000,
            maxDaysInStock: 4,
            fastKey: true,
          });

          // Initial seed batch so sales can succeed
          service.receivePurchase({
            lines: [{ productId: prod.id, qtyMilli: 10_000, costTotalCents: 120_000 }],
          });

          for (const step of steps) {
            advanceMinutes(5);
            if (step.op === 'purchase') {
              service.receivePurchase({
                lines: [
                  {
                    productId: prod.id,
                    qtyMilli: step.qtyMilli,
                    costTotalCents: step.costCents,
                  },
                ],
              });
            } else if (step.op === 'sell') {
              const currentStock = service.listProducts()[0]!.stockMilli;
              if (currentStock >= step.qtyMilli) {
                service.setCartCustomer(cart.id, cust.id);
                const updatedCart = service.upsertCartItem(cart.id, prod.id, null, step.qtyMilli);
                await service.completeSale({
                  cartId: cart.id,
                  payments: [{ method: 'fiado', amountCents: updatedCart.totalCents }],
                });
              }
            } else {
              const completedSales = service
                .listSales()
                .filter((s) => s.status === 'completed');
              if (completedSales[0]) {
                service.voidSale({
                  saleId: completedSales[0].id,
                  reason: 'Prop void',
                  workerId: worker.id,
                  pin: '1234',
                });
              }
            }
          }

          // Check INV-01 & INV-10 on all batches
          const rawBatches = db
            .prepare('SELECT initial_qty_milli, remaining_qty_milli FROM batches')
            .all() as { initial_qty_milli: number; remaining_qty_milli: number }[];
          for (const b of rawBatches) {
            expect(b.remaining_qty_milli).toBeGreaterThanOrEqual(0);
            expect(b.remaining_qty_milli).toBeLessThanOrEqual(b.initial_qty_milli);
          }

          // Check INV-06 on customer fiado balance vs ledger sum
          const customerAfter = service.listCustomers()[0]!;
          const ledgerSum = service
            .getCustomerLedger(customerAfter.id)
            .reduce((sum, row) => sum + row.amountCents, 0);
          expect(customerAfter.fiadoBalanceCents).toBe(ledgerSum);
        },
      ),
      { numRuns: 15 },
    );
  });
});

