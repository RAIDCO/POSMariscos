import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parsePesosToCents, parseQtyToMilli } from '../src/domain/format';
import { divRoundHalfUp, lineTotal, MAX_CENTS, MAX_QTY_MILLI } from '../src/domain/money';
import { allocateFifo, InsufficientStockError, type Batch } from '../src/domain/fifo';
import { fiadoBalance, makeCharge, makePayment } from '../src/domain/fiado';
import { paymentsCoverTotal, priceCart } from '../src/domain/pricing';

describe('money', () => {
  it('rounds half away from zero (hand-written oracle)', () => {
    expect(divRoundHalfUp(5, 2)).toBe(3); // 2.5 -> 3
    expect(divRoundHalfUp(4, 3)).toBe(1); // 1.33 -> 1
    expect(divRoundHalfUp(5, 3)).toBe(2); // 1.67 -> 2
    expect(divRoundHalfUp(-5, 2)).toBe(-3);
  });

  it('line total: 2.350 kg at $189.00/kg = $444.15', () => {
    expect(lineTotal(2350, 18900)).toBe(44415);
  });

  it('line total rounds to the centavo: 0.333 kg at $100.00/kg = $33.30', () => {
    expect(lineTotal(333, 10000)).toBe(3330);
  });

  it('rejects floats (INV-11)', () => {
    expect(() => lineTotal(1.5, 100)).toThrow(RangeError);
    expect(() => lineTotal(1000, 10.5)).toThrow(RangeError);
  });
});

const batch = (id: string, receivedAt: string, remaining: number, cost: number): Batch => ({
  id,
  receivedAt,
  initialQtyMilli: remaining,
  remainingQtyMilli: remaining,
  costTotalCents: cost,
});

describe('FIFO (INV-09, INV-01)', () => {
  const batches = [
    batch('new', '2026-10-02T00:00:00Z', 10000, 150000), // 10 kg for $1500
    batch('old', '2026-10-01T00:00:00Z', 5000, 50000), // 5 kg for $500
  ];

  it('takes the oldest batch first, even if listed later', () => {
    expect(allocateFifo(batches, 3000)).toEqual([{ batchId: 'old', qtyMilli: 3000, costCents: 30000 }]);
  });

  it('spans two batches and records both', () => {
    expect(allocateFifo(batches, 7000)).toEqual([
      { batchId: 'old', qtyMilli: 5000, costCents: 50000 },
      { batchId: 'new', qtyMilli: 2000, costCents: 30000 },
    ]);
  });

  it('refuses when stock is insufficient', () => {
    expect(() => allocateFifo(batches, 15001)).toThrow(InsufficientStockError);
  });

  it('does not mutate its input', () => {
    const snapshot = JSON.stringify(batches);
    allocateFifo(batches, 7000);
    expect(JSON.stringify(batches)).toBe(snapshot);
  });

  it('property: allocations sum to the request and never exceed a batch', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 50000 }), { minLength: 1, maxLength: 6 }),
        fc.nat(100),
        (sizes, pct) => {
          const bs = sizes.map((s, i) =>
            batch(`b${i}`, `2026-10-${String(i + 1).padStart(2, '0')}T00:00:00Z`, s, s * 10),
          );
          const total = sizes.reduce((a, b) => a + b, 0);
          const req = Math.max(1, Math.floor((total * pct) / 100));
          const alloc = allocateFifo(bs, req);
          expect(alloc.reduce((s, a) => s + a.qtyMilli, 0)).toBe(req);
          for (const a of alloc) {
            const b = bs.find((x) => x.id === a.batchId)!;
            expect(a.qtyMilli).toBeLessThanOrEqual(b.remainingQtyMilli);
          }
        },
      ),
    );
  });
});

describe('fiado ledger (INV-06)', () => {
  it('balance is derived from the ledger', () => {
    const ledger = [makeCharge(100000)];
    expect(fiadoBalance(ledger)).toBe(100000);
    ledger.push(makePayment(40000, fiadoBalance(ledger)));
    expect(fiadoBalance(ledger)).toBe(60000);
  });

  it('refuses overpayment and non-positive amounts', () => {
    expect(() => makePayment(100, 50)).toThrow(RangeError);
    expect(() => makeCharge(0)).toThrow(RangeError);
  });
});

describe('pricing', () => {
  const prices = { retailPriceCents: 20000, wholesalePriceCents: 17000 };

  it('wholesale toggle reprices every line', () => {
    const lines = [{ qtyMilli: 2000, prices }];
    expect(priceCart(lines, 'retail').totalCents).toBe(40000);
    expect(priceCart(lines, 'wholesale').totalCents).toBe(34000);
  });

  it('override wins over either list', () => {
    const lines = [{ qtyMilli: 1000, prices, unitPriceOverrideCents: 15000 }];
    expect(priceCart(lines, 'retail').totalCents).toBe(15000);
  });

  it('payments must equal the total, fiado included (INV-03)', () => {
    expect(
      paymentsCoverTotal(
        [
          { method: 'cash', amountCents: 10000 },
          { method: 'fiado', amountCents: 5000 },
        ],
        15000,
      ),
    ).toBe(true);
    expect(paymentsCoverTotal([{ method: 'cash', amountCents: 14999 }], 15000)).toBe(false);
  });
});

describe('a barcode is never a weight or a price', () => {
  it('refuses thirteen digits wherever an amount is typed, and any allowed pair can be priced', () => {
    for (const code of ['7501055300018', '750100000001', '10000', '9999999999999999999']) {
      expect(() => parseQtyToMilli(code)).toThrow('Invalid quantity');
    }
    expect(() => parsePesosToCents('7501055300018')).toThrow('Invalid money amount');
    expect(parseQtyToMilli('9999.999')).toBe(MAX_QTY_MILLI);
    expect(parsePesosToCents('999999.99')).toBe(MAX_CENTS);
    expect(Number.isSafeInteger(lineTotal(MAX_QTY_MILLI, MAX_CENTS))).toBe(true);
  });
});
