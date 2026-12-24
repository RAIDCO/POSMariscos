import { describe, expect, it } from 'vitest';
import type { SaleDto } from '../src/application/types';
import {
  type ActivePosScreenContext,
  applyContainerTare,
  createScaleFrameReader,
  createScaleStabilityTracker,
  extractSerialFrames,
  getScalePollCommand,
  isScaleActiveInScreen,
  normalizeScaleProtocol,
  parseScaleAsciiFrame,
  parseScaleFrameDetailed,
  resolveBarcodeScanRouting,
} from '../src/domain/hardware';
import { buildSaleTicket, renderTicketText } from '../src/application/ticket-format';
import { buildEscPosTicket, encodeCp850 } from '../src/infrastructure/hardware/escpos';
import { EscPosReceiptPrinter } from '../src/infrastructure/hardware/printer';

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

  it('follows the message layout in the Torrey PCR manual, page 18', () => {
    const read = (text: string) => {
      const reader = createScaleFrameReader();
      return extractSerialFrames('', text).frames.map((f) => reader.read(f));
    };
    const kinds = (text: string) => read(text).map((r) => r.kind);

    // The state comes on its own line, and the weight after it must not be sold.
    expect(kinds('NEG.\r  0.020 kg \r')).toEqual(['negative', 'negative']);
    expect(kinds('NEG.\r- 0.020 kg \r')).toEqual(['negative', 'negative']);
    expect(kinds('OVER LOAD\r 40.150 kg \r')).toEqual(['overload', 'overload']);
    expect(kinds('OUT OF RANGE\r 20.000 kg \r')).toEqual(['overload', 'overload']);
    // Only the weight right after the warning is blocked, and "NET" (tare on the scale) blocks none.
    expect(kinds('NEG.\r- 0.020 kg \r  1.250 kg \r').at(-1)).toBe('weight');
    const net = read('NET\r  1.250 kg \r').at(-1);
    expect(net?.kind === 'weight' && net.reading.weightMilli).toBe(1250);
  });

  it('converts ounces and refuses units it does not know, instead of taking them as kilos', () => {
    expect(parseScaleAsciiFrame(' 16.000 oz')?.weightMilli).toBe(454);
    expect(parseScaleAsciiFrame('  5.000 tj')).toBeNull();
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

  it('asks the scale for its weight only on screens where something is weighed', () => {
    expect(isScaleActiveInScreen({ tab: 'sales' })).toBe(true);
    expect(isScaleActiveInScreen({ tab: 'inventory', subTab: 'purchase' })).toBe(true);
    expect(isScaleActiveInScreen({ tab: 'inventory', subTab: 'adjust' })).toBe(true);
    // "¿Cuánto hay?" opens from the product's card.
    expect(isScaleActiveInScreen({ tab: 'inventory', subTab: 'catalog' })).toBe(true);
    expect(isScaleActiveInScreen({ tab: 'inventory', subTab: 'fridges' })).toBe(true);
    expect(isScaleActiveInScreen({ tab: 'orders', subTab: 'new_order' })).toBe(true);
    expect(isScaleActiveInScreen({ tab: 'settings' })).toBe(true);

    expect(isScaleActiveInScreen({ tab: 'fiado', subTab: 'accounts' })).toBe(false);
    expect(isScaleActiveInScreen({ tab: 'cash', subTab: 'cut' })).toBe(false);
    expect(isScaleActiveInScreen({ tab: 'inventory', subTab: 'prices' })).toBe(false);
  });

  it('routes each scan according to the open screen', () => {
    const code = '7501055300018';
    const action = (ctx: ActivePosScreenContext) => resolveBarcodeScanRouting(code, ctx).action;
    expect(resolveBarcodeScanRouting(` ${code} `, { tab: 'sales' })).toEqual({
      action: 'ADD_TO_ACTIVE_CART',
      barcode: code,
    });
    expect(action({ tab: 'inventory', subTab: 'purchase' })).toBe('SELECT_PURCHASE_PRODUCT');
    expect(action({ tab: 'inventory', subTab: 'adjust' })).toBe('SELECT_ADJUST_PRODUCT');
    expect(action({ tab: 'inventory', subTab: 'product' })).toBe('FILL_NEW_PRODUCT_BARCODE');
    expect(action({ tab: 'inventory', subTab: 'fridges' })).toBe('OPEN_PRODUCT');
    expect(action({ tab: 'orders', subTab: 'new_order' })).toBe('ADD_TO_NEW_ORDER');
    expect(action({ tab: 'settings' })).toBe('TEST_SCANNER');
    expect(action({ tab: 'cash', subTab: 'cut' })).toBe('IGNORE');
  });
});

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

const indexOfBytes = (haystack: Uint8Array, needle: number[]) =>
  Buffer.from(haystack).indexOf(Buffer.from(needle));

describe('Ticket printer', () => {
  it('opens the drawer first, leaves Chinese mode, and cuts the paper at the end', () => {
    const lines = buildSaleTicket(sampleSale);
    const bytes = buildEscPosTicket(lines, { openCashDrawer: true, paperWidthMm: 80 });
    expect(Array.from(bytes.slice(0, 7))).toEqual([0x1b, 0x40, 0x1b, 0x70, 0x00, 0x19, 0xfa]);
    expect(indexOfBytes(bytes, [0x1c, 0x2e, 0x1b, 0x74, 0x02])).toBeGreaterThan(0);
    expect(Array.from(bytes.slice(-4))).toEqual([0x1d, 0x56, 0x42, 0x00]);

    const closed = buildEscPosTicket(lines, { openCashDrawer: false, paperWidthMm: 80 });
    expect(indexOfBytes(closed, [0x1b, 0x70])).toBe(-1);
  });

  it('sends Spanish accents as single bytes of code page 850, never as UTF-8', () => {
    expect(encodeCp850('áéíóúñÑü¿¡')).toEqual([0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0x81, 0xa8, 0xad]);
    expect(encodeCp850('n\u0303')).toEqual([0xa4]); // n + combining tilde, as macOS writes it
    expect(String.fromCharCode(...encodeCp850('“ā”🦐'))).toBe('"a"?');
    const bytes = buildEscPosTicket(buildSaleTicket(sampleSale), { paperWidthMm: 80 });
    expect(indexOfBytes(bytes, [0xc3])).toBe(-1);
  });

  it('never writes past the edge of 58 mm or 80 mm paper, even with long names', () => {
    const long = {
      ...sampleSale,
      items: [{ ...sampleSale.items[0]!, productName: 'Camarón cristal grande sin cabeza extra seleccionado del Pacífico' }],
    };
    for (const columns of [32, 48]) {
      const rows = renderTicketText(buildSaleTicket(long), columns).split('\n');
      expect(Math.max(...rows.map((r) => r.length))).toBeLessThanOrEqual(columns);
      const total = rows.find((r) => r.startsWith('Total'))!;
      expect(total).toHaveLength(columns);
      expect(total.endsWith('$185.00')).toBe(true);
    }
  });

  it('prints raw to ticket printers, through the driver to PDF, and says so when there is none', async () => {
    const printer = new EscPosReceiptPrinter();
    expect(await printer.printSaleReceipt(sampleSale)).toMatchObject({ printed: false });

    const jobs: string[] = [];
    printer.attachOsDelegate({
      listPrinters: async () => [],
      printText: async (_text, config) => void jobs.push(`driver:${config.deviceName}`),
      sendRaw: async (data, name) => void jobs.push(`raw:${name}:${data.length > 10 ? 'ticket' : 'x'}`),
    });
    printer.configure({ deviceName: 'POS-80', paperWidthMm: 80 });
    expect(await printer.printSaleReceipt(sampleSale)).toEqual({ printed: true });
    expect(await printer.openCashDrawer()).toEqual({ printed: true });
    printer.configure({ deviceName: 'Microsoft Print to PDF', paperWidthMm: 80 });
    expect(await printer.printSaleReceipt(sampleSale)).toEqual({ printed: true });
    expect((await printer.openCashDrawer()).printed).toBe(false);
    expect(jobs).toEqual(['raw:POS-80:ticket', 'raw:POS-80:ticket', 'driver:Microsoft Print to PDF']);
  });
});
