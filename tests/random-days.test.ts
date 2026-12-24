import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatCashCutTicketText, formatSaleTicketText } from '../src/application/ticket-format';
import { divRoundHalfUp, lineTotal } from '../src/domain/money';
import { errorMessage } from '../src/renderer/error-messages';
import { createStore } from './helpers';
import { PIN, row, rows, ACTIONS, type Shop, type Step } from './random-shop';

/**
 * Days at the shop made of random things done in a random order, mistakes included. Whatever
 * happens, after every single step the books must still add up. A failure prints the shortest list
 * of steps that breaks them. RANDOM_DAYS=200 runs many more than the usual few.
 */
const RUNS = Number(process.env['RANDOM_DAYS'] ?? 8);
const NAMES = Object.keys(ACTIONS);
/** Selling is what happens most, so it comes out more often. */
const BAG = [...NAMES, 'buy', 'addToCart', 'addToCart', 'addToCart', 'charge', 'charge', 'charge'];

/** Everything that a refused action must leave exactly as it was. */
const picture = (s: Shop) =>
  JSON.stringify([
    rows(s, 'SELECT id, remaining_qty_milli FROM batches ORDER BY id'),
    rows(s, 'SELECT id, status FROM sales ORDER BY id'),
    rows(s, 'SELECT id, fiado_balance_cents FROM customers ORDER BY id'),
    rows(s, 'SELECT * FROM cart_items ORDER BY id'),
    rows(s, 'SELECT id, status FROM orders ORDER BY id'),
    rows(s, 'SELECT id, retail_price_cents, active FROM products ORDER BY id'),
    rows(s, 'SELECT COUNT(*) FROM cash_movements UNION ALL SELECT COUNT(*) FROM fiado_ledger'),
  ]);

function checkBooks(s: Shop): void {
  // What is there = bought + corrections - sold, for every product, and never below zero.
  const stock = rows<{ id: string; there: number; bought: number; fixed: number; sold: number }>(
    s,
    `SELECT p.id,
       (SELECT COALESCE(SUM(remaining_qty_milli), 0) FROM batches WHERE product_id = p.id) AS there,
       (SELECT COALESCE(SUM(initial_qty_milli), 0) FROM batches
         WHERE product_id = p.id AND purchase_id IS NOT NULL) AS bought,
       (SELECT COALESCE(SUM(qty_delta_milli), 0) FROM inventory_adjustments
         WHERE product_id = p.id) AS fixed,
       (SELECT COALESCE(SUM(i.qty_milli), 0) FROM sale_items i JOIN sales v ON v.id = i.sale_id
         WHERE i.product_id = p.id AND v.status = 'completed') AS sold
     FROM products p`,
  );
  for (const p of stock) expect(p.there, `stock of ${p.id}`).toBe(p.bought + p.fixed - p.sold);
  const shown = new Map(stock.map((p) => [p.id, p.there]));
  for (const p of s.service.listProducts()) {
    expect(p.stockMilli).toBe(shown.get(p.id));
    expect(p.stockMilli).toBeGreaterThanOrEqual(0);
  }

  // Every ticket adds up, line by line, and was paid exactly.
  const sales = s.service.listSales(1000);
  sales.forEach((sale, i) => expect(sale.folio).toBe(sales.length - i));
  for (const sale of sales) {
    for (const item of sale.items) {
      expect(item.lineTotalCents).toBe(lineTotal(item.qtyMilli, item.unitPriceCents));
      const used = item.batchesConsumed.reduce((sum, b) => sum + b.qtyMilli, 0);
      expect(used).toBe(item.qtyMilli);
    }
    expect(sale.items.reduce((sum, i) => sum + i.lineTotalCents, 0)).toBe(sale.totalCents);
    expect(sale.payments.reduce((sum, p) => sum + p.amountCents, 0)).toBe(sale.totalCents);
  }

  // What a customer owes is what was written down.
  for (const c of s.service.listCustomers()) {
    const ledger = s.service.getCustomerLedger(c.id);
    const written = row<{ t: number }>(
      s,
      `SELECT COALESCE(SUM(amount_cents), 0) AS t FROM fiado_ledger WHERE customer_id = '${c.id}'`,
    ).t;
    expect(c.fiadoBalanceCents).toBe(written);
    expect(ledger.length > 0 || c.fiadoBalanceCents === 0).toBe(true);
  }

  // The open accounts show the same total that will be charged.
  for (const cart of s.service.listCarts())
    expect(cart.items.reduce((sum, i) => sum + i.lineTotalCents, 0)).toBe(cart.totalCents);
}

/** Profit = sold - cost - waste, counting only the sales that stand. */
function checkProfit(s: Shop): void {
  const sales = s.service.listSales(1000);
  const profit = s.service.getProfitReport(PIN, s.worker.id);
  const standing = sales.filter((x) => x.status === 'completed');
  const cost = rows<{ q: number; c: number }>(
    s,
    `SELECT b.qty_milli AS q, b.unit_cost_cents_per_unit AS c FROM sale_item_batches b
     JOIN sale_items i ON i.id = b.sale_item_id JOIN sales v ON v.id = i.sale_id
     WHERE v.status = 'completed'`,
  ).reduce((sum, r) => sum + divRoundHalfUp(r.q * r.c, 1000), 0);
  expect(profit.totalRevenueCents).toBe(standing.reduce((sum, x) => sum + x.totalCents, 0));
  expect(profit.costOfGoodsSoldCents).toBe(cost);
  expect(profit.salesByWorker.reduce((sum, w) => sum + w.totalCents, 0)).toBe(
    profit.totalRevenueCents,
  );
}

function newShop(): Shop {
  const s = createStore();
  s.service.createWorker('Pepe');
  s.addProduct('Camarón', { presentations: [{ name: 'Bolsa 2 kg', qtyMilli: 2000 }] });
  s.addProduct('Pulpo', { presentations: [{ name: 'Marqueta', qtyMilli: null }] });
  s.addProduct('Salsa Ñora & «Doña Mari» 500 ml, la que pica');
  for (const p of s.service.listProducts()) s.buy(p.id, 40_000);
  const rosa = s.service.upsertCustomer({ name: 'Doña Rosa', alwaysWholesale: false });
  s.service.adjustFiadoBalance(rosa.id, 30_000, 'Debía de antes', s.worker.id, PIN);
  s.service.upsertCustomer({ name: 'El Faro', alwaysWholesale: true });
  return s;
}

describe('Random days at the shop', () => {
  it(`the books add up after every step (${RUNS} days)`, { timeout: 600_000 }, async () => {
    const done = new Map<string, number>();
    const refused = new Map<string, number>();
    const step = fc.tuple(
      fc.nat(BAG.length - 1),
      fc.nat(1_000_000),
      fc.nat(1_000_000),
      fc.nat(1_000_000),
    ) as fc.Arbitrary<Step>;

    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 5, maxLength: 90 }), async (steps) => {
        const s = newShop();
        try {
          let drawer: number | null = null;
          for (const [kind, a, b, c] of steps) {
            const name = BAG[kind]!;
            s.advanceMinutes(1);
            const before = picture(s);
            const cutBefore = s.service.getActiveCashCut();
            try {
              await ACTIONS[name]!(s, a, b, c);
              done.set(name, (done.get(name) ?? 0) + 1);
            } catch (err) {
              const raw = (err as Error).message;
              // Refused: nothing half done, and a message in Spanish for whoever is at the counter.
              if (name !== 'newProduct' && name !== 'removeAndMaybeUndo')
                expect(picture(s), `${name}: ${raw}`).toBe(before);
              expect(errorMessage(err), `untranslated: ${raw}`).not.toBe(raw);
              refused.set(raw.replace(/[\d-]+|: .*/g, ''), 1);
            }
            // The PIN locks itself after too many mistakes; the books are looked at afterwards.
            s.advanceMinutes(6);
            checkBooks(s);

            const cut = s.service.getActiveCashCut();
            if (cut && cutBefore?.id === cut.id && drawer !== null && name === 'moneyInOrOut') {
              const moved = cut.cashInCents - cut.cashOutCents;
              const movedBefore = cutBefore.cashInCents - cutBefore.cashOutCents;
              expect(cut.expectedCashCents - drawer).toBe(moved - movedBefore);
            }
            drawer = cut?.expectedCashCents ?? null;
          }
          checkProfit(s);
          for (const sale of s.service.listSales(20))
            for (const line of formatSaleTicketText(sale).split('\n'))
              expect(line.length).toBeLessThanOrEqual(32);
          for (const cut of s.service.listCashCuts())
            for (const line of formatCashCutTicketText(cut).split('\n'))
              expect(line.length).toBeLessThanOrEqual(32);
        } finally {
          s.db.close();
        }
      }),
      { numRuns: RUNS },
    );
    // Every kind of action really happened, so the test is not green for doing nothing.
    if (RUNS >= 40) for (const name of NAMES) expect(done.get(name) ?? 0, name).toBeGreaterThan(0);
    if (process.env['RANDOM_DAYS']) console.log([...done], [...refused.keys()]);
  });
});
