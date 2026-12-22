import { describe, expect, it } from 'vitest';
import type { SaleDto } from '../src/application/types';
import {
  applyContainerTare,
  createScaleStabilityTracker,
  extractSerialFrames,
  getScalePollCommand,
  isScaleActiveInScreen,
  normalizeScaleProtocol,
  parseScaleAsciiFrame,
  parseScaleFrameDetailed,
  resolveBarcodeScanRouting,
} from '../src/domain/hardware';
import {
  buildEscPosBuffer,
  buildTestEscPosBuffer,
} from '../src/infrastructure/hardware/printer';

describe('Torrey PCR Series & Hardware Peripherals', () => {
  it('emits ASCII P (0x50) poll command for TORREY_PCR and normalizes legacy protocol names', () => {
    expect(normalizeScaleProtocol('TORREY')).toBe('TORREY_PCR');
    expect(normalizeScaleProtocol('TORREY_PCR')).toBe('TORREY_PCR');
    expect(normalizeScaleProtocol('TORREY_CONTINUOUS')).toBe('TORREY_CONTINUOUS');
    expect(normalizeScaleProtocol(undefined)).toBe('TORREY_PCR');

    expect(Array.from(getScalePollCommand('TORREY_PCR') ?? [])).toEqual([0x50]);
    expect(getScalePollCommand('TORREY_CONTINUOUS')).toBeNull();
    expect(getScalePollCommand('RHINO')).toBeNull();
  });

  it('reassembles fragmented USB-RS232 serial chunks cleanly across CR/LF/ETX boundaries', () => {
    const step1 = extractSerialFrames('', '  1.');
    expect(step1).toEqual({ frames: [], remainder: '  1.' });

    const step2 = extractSerialFrames(step1.remainder, '250 kg\r\n 00.50');
    expect(step2).toEqual({ frames: ['1.250 kg'], remainder: ' 00.50' });

    const step3 = extractSerialFrames(step2.remainder, '0 kg\r');
    expect(step3).toEqual({ frames: ['00.500 kg'], remainder: '' });
  });

  it('parses Torrey PCR, Rhino, gram, pound, negative, and overload frames accurately', () => {
    const torrey = parseScaleAsciiFrame('  1.250 kg\r\n');
    expect(torrey).toEqual({
      weightMilli: 1250,
      weightKg: 1.25,
      stable: true,
      unit: 'kg',
      status: 'ok',
      rawFrame: '1.250 kg',
    });

    expect(parseScaleAsciiFrame('002.400\r')?.weightMilli).toBe(2400);
    expect(parseScaleAsciiFrame('ST,GS,+  2.450kg\r\n')?.stable).toBe(true);
    expect(parseScaleAsciiFrame('US,GS,+  0.840kg\r\n')?.stable).toBe(false);
    expect(parseScaleAsciiFrame('750 g')).toMatchObject({ weightMilli: 750, weightKg: 0.75, unit: 'g' });

    expect(parseScaleFrameDetailed(' -0.050 kg').kind).toBe('negative');
    expect(parseScaleFrameDetailed('------').kind).toBe('overload');
    expect(parseScaleFrameDetailed('EEEE').kind).toBe('overload');
    expect(parseScaleFrameDetailed('OVERLOAD').kind).toBe('overload');
    expect(parseScaleAsciiFrame('---ERROR---')).toBeNull();
  });

  it('requires consecutive matching readings to confirm Torrey PCR stability and computes container tare', () => {
    const tracker = createScaleStabilityTracker(2, 2);

    const p1 = parseScaleFrameDetailed('  1.180 kg');
    const p2 = parseScaleFrameDetailed('  1.248 kg');
    const p3 = parseScaleFrameDetailed('  1.250 kg');
    expect(p1.kind === 'weight' && tracker.push(p1).stable).toBe(false);
    expect(p2.kind === 'weight' && tracker.push(p2).stable).toBe(false);
    expect(p3.kind === 'weight' && tracker.push(p3).stable).toBe(true);

    // Explicit zero reading settles immediately
    const zero = parseScaleFrameDetailed('  0.000 kg');
    expect(zero.kind === 'weight' && tracker.push(zero).stable).toBe(true);

    // Container tare subtracts tray/bag weight cleanly without ever going negative
    expect(applyContainerTare(1250, 45)).toBe(1205);
    expect(applyContainerTare(30, 45)).toBe(0);
  });

  it('dynamically activates the Torrey PCR only on weighing screens (Vender, Compras, Merma)', () => {
    expect(isScaleActiveInScreen({ tab: 'sales' }).active).toBe(true);
    expect(isScaleActiveInScreen({ tab: 'inventory', subTab: 'purchase' }).active).toBe(true);
    expect(isScaleActiveInScreen({ tab: 'inventory', subTab: 'adjust' }).active).toBe(true);
    expect(isScaleActiveInScreen({ tab: 'orders', subTab: 'new_order' }).active).toBe(true);

    expect(isScaleActiveInScreen({ tab: 'fiado', subTab: 'accounts' }).active).toBe(false);
    expect(isScaleActiveInScreen({ tab: 'management', subTab: 'cash_cut' }).active).toBe(false);
    expect(isScaleActiveInScreen({ tab: 'inventory', subTab: 'catalog' }).active).toBe(false);
  });

  it('routes barcode scanner reads dynamically according to the active screen', () => {
    expect(resolveBarcodeScanRouting('7501055300018', { tab: 'sales' })).toEqual({
      action: 'ADD_TO_ACTIVE_CART',
      barcode: '7501055300018',
    });
    expect(
      resolveBarcodeScanRouting('7501055300018', { tab: 'inventory', subTab: 'purchase' }),
    ).toEqual({ action: 'SELECT_PURCHASE_PRODUCT', barcode: '7501055300018' });
    expect(
      resolveBarcodeScanRouting('7501055300018', { tab: 'inventory', subTab: 'adjust' }),
    ).toEqual({ action: 'SELECT_ADJUST_PRODUCT', barcode: '7501055300018' });
    expect(
      resolveBarcodeScanRouting('7509998887776', { tab: 'inventory', subTab: 'new_product' }),
    ).toEqual({ action: 'FILL_NEW_PRODUCT_BARCODE', barcode: '7509998887776' });
    expect(
      resolveBarcodeScanRouting('7501055300018', { tab: 'management', subTab: 'cash_cut' }).action,
    ).toBe('IGNORE');
  });

  it('builds ESC/POS thermal ticket byte streams with optional RJ11 cash drawer pulse', () => {
    const sampleSale: SaleDto = {
      id: 'sale-1',
      folio: 42,
      terminalId: 'CAJA-1',
      workerId: 'w-1',
      workerName: 'Caja 1',
      customerId: null,
      customerName: null,
      priceList: 'retail',
      status: 'completed',
      totalCents: 18500,
      createdAt: '2026-10-25T12:00:00.000Z',
      voidedReason: null,
      voidedAt: null,
      replacesSaleId: null,
      items: [
        {
          id: 'item-1',
          productId: 'p-1',
          productName: 'Camarón Cristal',
          baseUnit: 'kg',
          presentationId: null,
          presentationName: null,
          qtyMilli: 1000,
          unitPriceCents: 18500,
          lineTotalCents: 18500,
          batchesConsumed: [],
        },
      ],
      payments: [{ id: 'pay-1', method: 'cash', amountCents: 18500 }],
    };

    const withDrawer = buildEscPosBuffer(sampleSale, { openCashDrawer: true, paperWidthMm: 80 });
    expect(Array.from(withDrawer.slice(0, 7))).toEqual([0x1b, 0x40, 0x1b, 0x70, 0x00, 0x19, 0xfa]);
    expect(buildTestEscPosBuffer('CAJA-1', 58).byteLength).toBeGreaterThan(40);
  });
});
