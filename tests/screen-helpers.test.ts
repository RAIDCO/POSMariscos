import { describe, expect, it } from 'vitest';
import { resolveProductIcon } from '../src/domain/product-icons';
import { pressKey } from '../src/renderer/components/ui/NumPad';
import { draftFromProduct, draftToInput } from '../src/renderer/features/inventory/product-draft';
import { suggestCash } from '../src/renderer/features/sales/checkout-payments';
import { rangeOfDays } from '../src/renderer/format-time';

describe('product pictures', () => {
  it('guesses the picture from the name, then from the category', () => {
    expect(resolveProductIcon({ name: 'Camarón Cristal Grande' })).toBe('shrimp');
    expect(resolveProductIcon({ name: 'PULPO maya' })).toBe('octopus');
    expect(resolveProductIcon({ name: 'Especial de la casa', categoryName: 'Camarón' })).toBe(
      'shrimp',
    );
    expect(resolveProductIcon({ name: 'Bolsa de regalo' })).toBe('box');
  });

  it('respects the picture chosen by hand and ignores one that no longer exists', () => {
    expect(resolveProductIcon({ name: 'Camarón', icon: 'sauce' })).toBe('sauce');
    expect(resolveProductIcon({ name: 'Camarón', icon: 'gone' })).toBe('shrimp');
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
  it('needs only a name and a price: fridge, code and the rest stay empty', () => {
    const draft = { ...draftFromProduct(null, ''), name: 'Jaiba', retail: '180' };
    const input = draftToInput(draft, undefined);
    expect(input.name).toBe('Jaiba');
    expect(input.fridgeId ?? null).toBeNull();
    expect(input.barcode ?? null).toBeNull();
  });
});
