import { describe, expect, it } from 'vitest';
import type { CartItemDto, ProductDto } from '../src/application/types';
import { parseScaleAsciiFrame } from '../src/domain/hardware';
import { errorMessage } from '../src/renderer/error-messages';
import { formatCalendarDate } from '../src/renderer/format-time';
import { describeAuditAction } from '../src/renderer/features/settings/audit-labels';
import { findByBarcode, resolveScanAction } from '../src/renderer/features/sales/barcode-lookup';
import { findShortage } from '../src/renderer/features/sales/cart-stock';
import { evaluateCheckout, missingFor } from '../src/renderer/features/sales/checkout-payments';

const EMPTY = { cashTendered: '', mixedCash: '', mixedTransfer: '', mixedCard: '', mixedFiado: '' };

function product(partial: Partial<ProductDto> & Pick<ProductDto, 'id' | 'baseUnit'>): ProductDto {
  return {
    name: partial.id,
    barcode: null,
    categoryId: null,
    categoryName: null,
    retailPriceCents: 10000,
    wholesalePriceCents: 9000,
    minStockMilli: 0,
    fastKey: false,
    active: true,
    stockMilli: 10000,
    fridgeId: null,
    fridgeName: null,
    icon: null,
    photoAt: null,
    isLowStockAlert: false,
    lastEntryAt: null,
    latestCostPerUnitCents: null,
    presentations: [],
    ...partial,
  };
}

describe('Checkout rules at the counter', () => {
  it('refuses a cash sale when the customer handed over less than the total', () => {
    const res = evaluateCheckout('cash', 24550, false, { ...EMPTY, cashTendered: '200' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.shortfallCents).toBe(4550);
      expect(res.reason).toBe('Faltan $45.50');
    }
  });

  it('records the sale total (not the bill) as the cash payment and computes the change', () => {
    const res = evaluateCheckout('cash', 24550, false, { ...EMPTY, cashTendered: '500' });
    expect(res).toEqual({ ok: true, payments: [{ method: 'cash', amountCents: 24550 }], changeCents: 25450 });
  });

  it('treats an empty "received" field as exact payment', () => {
    const res = evaluateCheckout('cash', 9900, false, EMPTY);
    expect(res).toEqual({ ok: true, payments: [{ method: 'cash', amountCents: 9900 }], changeCents: 0 });
  });

  it('accepts card (Mercado Pago / terminal) payment for the exact sale total', () => {
    const res = evaluateCheckout('card', 34500, false, EMPTY);
    expect(res).toEqual({ ok: true, payments: [{ method: 'card', amountCents: 34500 }], changeCents: 0 });
  });

  it('needs a customer for fiado, alone or as part of a mixed payment', () => {
    expect(evaluateCheckout('fiado', 5000, false, EMPTY).ok).toBe(false);
    expect(evaluateCheckout('fiado', 5000, true, EMPTY).ok).toBe(true);
    expect(evaluateCheckout('mixed', 5000, false, { ...EMPTY, mixedCash: '20', mixedFiado: '30' }).ok).toBe(false);
  });

  it('only accepts mixed payments that add up exactly to the total', () => {
    expect(evaluateCheckout('mixed', 10000, true, { ...EMPTY, mixedCash: '60', mixedTransfer: '30' }).ok).toBe(false);
    expect(evaluateCheckout('mixed', 10000, true, { ...EMPTY, mixedCash: '60', mixedTransfer: '50' }).ok).toBe(false);
    expect(evaluateCheckout('mixed', 10000, true, { ...EMPTY, mixedCash: '60', mixedTransfer: '30', mixedFiado: '10' })).toEqual({
      ok: true,
      payments: [
        { method: 'cash', amountCents: 6000 },
        { method: 'transfer', amountCents: 3000 },
        { method: 'fiado', amountCents: 1000 },
      ],
      changeCents: 0,
    });
  });
});

describe('The rest of a mixed payment', () => {
  it('works out what is missing, with card as one of the parts', () => {
    const inputs = { ...EMPTY, mixedCash: '1000' };
    expect(missingFor('mixedCard', 229_050, inputs)).toBe(129_050);
    expect(evaluateCheckout('mixed', 229_050, false, { ...inputs, mixedCard: '1290.50' })).toMatchObject({
      ok: true,
      payments: [
        { method: 'cash', amountCents: 100_000 },
        { method: 'card', amountCents: 129_050 },
      ],
    });
  });

  it('offers nothing when the other parts already cover it or are not numbers', () => {
    expect(missingFor('mixedCard', 5000, { ...EMPTY, mixedCash: '50' })).toBeNull();
    expect(missingFor('mixedCard', 5000, { ...EMPTY, mixedCash: 'x' })).toBeNull();
  });
});

describe('Barcode scans at the counter', () => {
  const shrimp = product({
    id: 'camaron',
    baseUnit: 'kg',
    barcode: '750100',
    presentations: [
      { id: 'bolsa2', productId: 'camaron', name: 'Bolsa 2 kg', qtyMilli: 2000, barcode: '750101' },
      { id: 'caja', productId: 'camaron', name: 'Caja variable', qtyMilli: null, barcode: '750102' },
    ],
  });
  const salsa = product({ id: 'salsa', baseUnit: 'piece', barcode: '750200' });

  it('sends products sold by the kilo to the scale instead of adding a blind kilo', () => {
    const match = findByBarcode([shrimp, salsa], '750100');
    expect(match?.product.id).toBe('camaron');
    expect(resolveScanAction(match!)).toEqual({ kind: 'weigh', presentation: null });
  });

  it('adds fixed presentations by their own barcode and quantity', () => {
    const match = findByBarcode([shrimp, salsa], ' 750101 ');
    expect(resolveScanAction(match!)).toEqual({ kind: 'add', presentationId: 'bolsa2', addMilli: 2000 });
  });

  it('weighs variable-weight boxes and adds one piece for piece products', () => {
    expect(resolveScanAction(findByBarcode([shrimp], '750102')!).kind).toBe('weigh');
    expect(resolveScanAction(findByBarcode([salsa], '750200')!)).toEqual({ kind: 'add', presentationId: null, addMilli: 1000 });
    expect(findByBarcode([shrimp, salsa], '999')).toBeNull();
  });
});

describe('More on the account than in the store', () => {
  const line = (productId: string, qtyMilli: number, availableStockMilli: number) =>
    ({
      productId,
      productName: productId,
      qtyMilli,
      availableStockMilli,
      baseUnit: 'kg',
    }) as CartItemDto;

  it('says which product and how much before charging, adding up its lines', () => {
    expect(findShortage([])).toBeNull();
    expect(findShortage([line('Pulpo', 2000, 2000), line('Mojarra', 500, 9000)])).toBeNull();
    expect(findShortage([line('Mojarra', 500, 9000), line('Pulpo', 2001, 2000)])).toEqual({
      productId: 'Pulpo',
      message: 'Pulpo: la cuenta lleva 2.001 kg y según el programa hay 2 kg.',
    });
    expect(findShortage([line('Pulpo', 1500, 2000), line('Pulpo', 1000, 2000)])?.message).toBe(
      'Pulpo: la cuenta lleva 2.5 kg y según el programa hay 2 kg.',
    );
  });
});

describe('Scale frames', () => {
  it('rejects negative readings instead of reading them as positive weight', () => {
    expect(parseScaleAsciiFrame('US,GS,-  0.120kg')).toBeNull();
    expect(parseScaleAsciiFrame('-0.500 kg')).toBeNull();
    expect(parseScaleAsciiFrame('ST,GS,+  1.250kg')?.weightMilli).toBe(1250);
    expect(parseScaleAsciiFrame('2.2046 lb')?.weightMilli).toBe(1000);
  });
});

describe('Messages the worker sees', () => {
  it('translates backend errors into Spanish and strips the Electron prefix', () => {
    expect(errorMessage(new Error("Error invoking remote method 'pos:rpc': Error: Invalid manager PIN"))).toBe(
      'PIN incorrecto. Pide al encargado que lo escriba.',
    );
    expect(errorMessage(new Error('Insufficient stock: requested 2500, available 1250'))).toContain(
      'se pidieron 2.5 y hay 1.25',
    );
    expect(
      errorMessage(new Error('Insufficient stock of "Pulpo": requested 2500, available 1250')),
    ).toContain('No alcanza Pulpo: se pidieron 2.5 y hay 1.25');
    expect(errorMessage(new RangeError('Invalid money amount: "abc"'))).toContain('"abc" no es un monto válido');
    expect(errorMessage(new Error('[{"code":"invalid_type","path":[0]}]'))).toBe(
      'Algún dato no es válido. Revisa los campos e intenta de nuevo.',
    );
    expect(errorMessage('Algo raro')).toBe('Algo raro');
  });

  it('labels audit actions, including denied PIN attempts', () => {
    expect(describeAuditAction('void_sale')).toEqual({ label: 'Venta cancelada', denied: false });
    expect(describeAuditAction('void_sale:denied_invalid_pin')).toEqual({
      label: 'PIN incorrecto: venta cancelada',
      denied: true,
    });
  });

  it('formats calendar dates without shifting the day across time zones', () => {
    expect(formatCalendarDate('2026-11-05')).toMatch(/5/);
    expect(formatCalendarDate('2026-11-05')).not.toMatch(/4/);
  });
});
