import { describe, expect, it } from 'vitest';
import { knownIcon, PRODUCT_ICONS, suggestIcon } from '../src/domain/product-icons';
import { cropSquare, dragFraming, WHOLE } from '../src/renderer/components/photo/crop';
import { pressKey } from '../src/renderer/components/ui/NumPad';
import type { ProductDto } from '../src/application/types';
import { searchProducts } from '../src/renderer/components/products/product-search';
import { isSoldOut, stockLine } from '../src/renderer/components/products/readiness';
import { draftFromProduct, draftToInput } from '../src/renderer/features/products/product-draft';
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

const octopus: ProductDto = {
  id: 'pulpo',
  name: 'Pulpo cocido',
  barcode: '750100',
  categoryId: null,
  categoryName: 'Pulpo',
  baseUnit: 'kg',
  retailPriceCents: 340_00,
  wholesalePriceCents: 310_50,
  fastKey: true,
  active: true,
  icon: 'octopus',
  photoAt: null,
  stockMilli: 7500,
  lastEntryAt: '2026-12-20T15:00:00.000Z',
  latestCostPerUnitCents: null,
  presentations: [],
};

describe('product form', () => {
  const input = (change: Partial<ReturnType<typeof draftFromProduct>>, of: ProductDto | null) =>
    draftToInput({ ...draftFromProduct(of, ''), ...change }, of, 'w1');

  it('needs only a name to register one', () => {
    const jaiba = input({ name: ' Jaiba ' }, null);
    expect(jaiba).toMatchObject({ name: 'Jaiba', retailPriceCents: 0, barcode: null });
    expect(jaiba.id).toBeUndefined();
    expect(jaiba.photo).toBeUndefined();
    expect(jaiba.countedMilli).toBeUndefined();
  });

  it('saves the same thing it opened with, without counting anything again', () => {
    const same = input({}, octopus);
    expect(same).toMatchObject({ retailPriceCents: 340_00, wholesalePriceCents: 310_50 });
    expect(same.countedMilli).toBeUndefined();
    expect(same.presentations).toBeUndefined();
  });

  it('corrects the stock only when somebody writes another amount', () => {
    expect(input({ stock: '6.25' }, octopus).countedMilli).toBe(6250);
    expect(input({ stock: '0' }, octopus).countedMilli).toBe(0);
    expect(input({ stock: '' }, octopus).countedMilli).toBeUndefined();
    expect(input({ name: 'Jaiba', stock: '3' }, null).countedMilli).toBe(3000);
    expect(() => input({ stock: 'mucho' }, octopus)).toThrow('Invalid quantity');
  });

  it('without a wholesale price uses the normal one', () => {
    expect(input({ wholesale: '' }, octopus).wholesalePriceCents).toBe(340_00);
  });
});

describe('product list', () => {
  it('finds by name without accents and by barcode', () => {
    expect(searchProducts([octopus], 'PÚLPO coc')).toHaveLength(1);
    expect(searchProducts([octopus], '750100')).toHaveLength(1);
    expect(searchProducts([octopus], 'jaiba')).toHaveLength(0);
  });

  it('tells sold out apart from never counted', () => {
    const none = { ...octopus, stockMilli: 0 };
    expect([isSoldOut(none), stockLine(none)]).toEqual([true, 'Se acabó']);
    const never = { ...none, lastEntryAt: null };
    expect([isSoldOut(never), stockLine(never)]).toEqual([false, 'Sin contar']);
    expect(stockLine(octopus)).toBe('Hay 7.5 kg');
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
