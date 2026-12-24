import { describe, expect, it } from 'vitest';
import { knownIcon, PRODUCT_ICONS, suggestIcon } from '../src/domain/product-icons';
import { cropSquare, dragFraming, WHOLE } from '../src/renderer/components/photo/crop';
import { pressKey } from '../src/renderer/components/ui/NumPad';
import { draftFromProduct, draftToInput } from '../src/renderer/features/inventory/product-draft';
import { suggestCash } from '../src/renderer/features/sales/checkout-payments';
import { rangeOfDays } from '../src/renderer/format-time';

describe('product pictures', () => {
  it('suggests one from the name, then from the category, or none at all', () => {
    expect(suggestIcon('Camarón Cristal Grande')).toBe('shrimp');
    expect(suggestIcon('PULPO maya')).toBe('octopus');
    expect(suggestIcon('Ceviche de pescado')).toBe('ceviche');
    expect(suggestIcon('Salsa Huichol negra')).toBe('sauce-black');
    expect(suggestIcon('Especial de la casa', 'Camarón')).toBe('shrimp');
    expect(suggestIcon('Regalo')).toBeNull();
  });

  it('stays blank until one is chosen, and when the chosen one no longer exists', () => {
    expect(knownIcon(null)).toBeNull();
    expect(knownIcon('gone')).toBeNull();
    expect(knownIcon('sauce')).toBe('sauce');
    expect(new Set(PRODUCT_ICONS.map((i) => i.id)).size).toBe(PRODUCT_ICONS.length);
  });
});

describe('on-screen keypad', () => {
  const type = (keys: string[], decimals = 3) =>
    keys.reduce((value, key) => pressKey(value, key, false, decimals), '');

  it('types weights and amounts without allowing impossible ones', () => {
    expect(type(['1', '.', '2', '5'])).toBe('1.25');
    expect(type(['.', '5'])).toBe('0.5');
    expect(type(['1', '.', '.', '5'])).toBe('1.5');
    expect(type(['0', '7'])).toBe('7');
    expect(type(['1', '.', '2', '3', '4'], 2)).toBe('1.23');
    expect(type(['1', '2', '⌫'])).toBe('1');
  });

  it('replaces a suggested value with the first key', () => {
    expect(pressKey('12.5', '3', true, 2)).toBe('3');
  });
});

describe('cash suggestions', () => {
  it('never suggests less than the total', () => {
    expect(suggestCash(1865_50)).toEqual([1900_00, 2000_00]);
    expect(suggestCash(395_50)).toEqual([400_00, 500_00, 1000_00]);
    expect(suggestCash(200_00)).toEqual([200_00, 500_00, 1000_00]);
  });
});

describe('days in the store', () => {
  it('cuts the day at midnight in Aguascalientes, not in UTC', () => {
    expect(rangeOfDays('2026-12-22')).toEqual({
      fromIso: '2026-12-22T06:00:00.000Z',
      toIso: '2026-12-23T06:00:00.000Z',
    });
    expect(rangeOfDays('2026-12-01', '2026-12-31').toIso).toBe('2027-01-01T06:00:00.000Z');
  });
});

describe('new product', () => {
  it('can be saved before knowing the price, which then needs no PIN', () => {
    const input = draftToInput({ ...draftFromProduct(null, ''), name: 'Jaiba' }, undefined);
    expect(input.retailPriceCents).toBe(0);
    expect(input.photo).toBeUndefined();
  });

  it('needs only a name and a price: fridge, code and the rest stay empty', () => {
    const draft = { ...draftFromProduct(null, ''), name: 'Jaiba', retail: '180' };
    const input = draftToInput(draft, undefined);
    expect(input.name).toBe('Jaiba');
    expect(input.fridgeId ?? null).toBeNull();
    expect(input.barcode ?? null).toBeNull();
  });
});

describe('framing a photo', () => {
  it('keeps the biggest square and never leaves the picture', () => {
    expect(cropSquare(1280, 720, WHOLE)).toEqual({ left: 280, top: 0, size: 720 });
    expect(cropSquare(1280, 720, { zoom: 2, x: 0, y: 1 })).toEqual({
      left: 0,
      top: 360,
      size: 360,
    });
    expect(cropSquare(100, 400, { zoom: 99, x: 0.5, y: 0.5 }).size).toBe(25);
  });

  it('follows the finger and stops at the border', () => {
    const near = { ...WHOLE, zoom: 2 };
    const right = dragFraming(1000, 1000, near, 0.25, 0);
    expect(right.x).toBeCloseTo(0.375);
    expect(dragFraming(1000, 1000, near, 5, 0).x).toBeCloseTo(0.25);
    // Coming back moves at once, without undoing the part that went past the border.
    expect(dragFraming(1000, 1000, dragFraming(1000, 1000, near, 5, 0), -0.1, 0).x).toBeCloseTo(
      0.3,
    );
  });
});
