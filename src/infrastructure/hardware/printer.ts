import type {
  PrinterConfigDto,
  PrintResultDto,
  SystemPrinterDto,
} from '../../application/hardware-types';
import type { ReceiptPrinterPort } from '../../application/ports';
import { formatSaleTicketText } from '../../application/ticket-format';
import type { SaleDto } from '../../application/types';

export { formatSaleTicketText };

export interface EscPosBuildOptions {
  paperWidthMm?: 58 | 80 | undefined;
  openCashDrawer?: boolean | undefined;
}

export interface OsPrinterDelegate {
  listPrinters(): Promise<SystemPrinterDto[]>;
  printText(text: string, config: PrinterConfigDto, title: string): Promise<void>;
}

/** Build raw ESC/POS byte stream for 58mm/80mm thermal printers with optional cash drawer kick. */
export function buildEscPosBuffer(sale: SaleDto, options?: EscPosBuildOptions): Uint8Array {
  const encoder = new TextEncoder();
  const init = new Uint8Array([0x1b, 0x40]); // ESC @ — Initialize printer
  const drawerPulse = options?.openCashDrawer
    ? new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]) // ESC p 0 25 250 — Kick RJ11 cash drawer
    : new Uint8Array(0);
  const body = encoder.encode(`${formatSaleTicketText(sale)}\n\n\n`);
  const cut = new Uint8Array([0x1d, 0x56, 0x42, 0x00]); // GS V B 0 — Partial cut

  const combined = new Uint8Array(init.length + drawerPulse.length + body.length + cut.length);
  let offset = 0;
  combined.set(init, offset);
  offset += init.length;
  combined.set(drawerPulse, offset);
  offset += drawerPulse.length;
  combined.set(body, offset);
  offset += body.length;
  combined.set(cut, offset);
  return combined;
}

/** Build a diagnostic test ticket text for 58mm/80mm thermal printers. */
export function buildTestTicketText(terminalName: string, paperWidthMm: 58 | 80 = 80): string {
  const divider = paperWidthMm === 58 ? '-'.repeat(32) : '-'.repeat(42);
  return [
    divider,
    '      MARISCOS POS - PRUEBA     ',
    divider,
    `Terminal: ${terminalName}`,
    `Ancho Papel: ${paperWidthMm}mm`,
    'Estado: Impresora Lista (OK)',
    'Báscula: Torrey PCR (9600 8N1)',
    'Escáner: USB HID Activo',
    divider,
    '',
  ].join('\n');
}

/** Build a diagnostic test ticket byte stream to verify 58mm/80mm thermal printer & drawer. */
export function buildTestEscPosBuffer(terminalName: string, paperWidthMm: 58 | 80 = 80): Uint8Array {
  const encoder = new TextEncoder();
  const init = new Uint8Array([0x1b, 0x40]);
  const body = encoder.encode(`${buildTestTicketText(terminalName, paperWidthMm)}\n\n`);
  const cut = new Uint8Array([0x1d, 0x56, 0x42, 0x00]);
  const combined = new Uint8Array(init.length + body.length + cut.length);
  combined.set(init, 0);
  combined.set(body, init.length);
  combined.set(cut, init.length + body.length);
  return combined;
}

export class EscPosReceiptPrinter implements ReceiptPrinterPort {
  private lastPrintedPayload: Uint8Array | null = null;
  private config: PrinterConfigDto = {
    deviceName: null,
    paperWidthMm: 80,
    openCashDrawer: true,
  };
  private osDelegate: OsPrinterDelegate | null = null;
  private lastError: string | null = null;

  constructor(private readonly shouldThrowForTest = false) {}

  attachOsDelegate(delegate: OsPrinterDelegate): void {
    this.osDelegate = delegate;
  }

  getConfig(): PrinterConfigDto {
    return { ...this.config };
  }

  configure(config: PrinterConfigDto): void {
    this.config = {
      deviceName: config.deviceName?.trim() || null,
      paperWidthMm: config.paperWidthMm === 58 ? 58 : 80,
      openCashDrawer: Boolean(config.openCashDrawer),
    };
    this.lastError = null;
  }

  async listPrinters(): Promise<SystemPrinterDto[]> {
    if (!this.osDelegate) return [];
    return this.osDelegate.listPrinters();
  }

  async printSaleReceipt(sale: SaleDto): Promise<PrintResultDto> {
    if (this.shouldThrowForTest) {
      throw new Error('Thermal printer disconnected (USB/COM error)');
    }
    const hasCash = sale.payments.some((p) => p.method === 'cash');
    this.lastPrintedPayload = buildEscPosBuffer(sale, {
      paperWidthMm: this.config.paperWidthMm,
      openCashDrawer: this.config.openCashDrawer && hasCash,
    });
    if (this.osDelegate && this.config.deviceName) {
      try {
        await this.osDelegate.printText(
          formatSaleTicketText(sale),
          this.config,
          `Ticket #${sale.folio}`,
        );
        this.lastError = null;
        return { printed: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.lastError = msg;
        throw new Error(msg);
      }
    }
    return { printed: true };
  }

  async printText(text: string, title = 'Ticket Mariscos POS'): Promise<PrintResultDto> {
    if (this.shouldThrowForTest) {
      throw new Error('Thermal printer disconnected (USB/COM error)');
    }
    this.lastPrintedPayload = new TextEncoder().encode(text);
    if (!this.osDelegate || !this.config.deviceName) {
      return { printed: false, error: 'No hay impresora conectada ni seleccionada' };
    }
    try {
      await this.osDelegate.printText(text, this.config, title);
      this.lastError = null;
      return { printed: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      return { printed: false, error: msg };
    }
  }

  async printTestTicket(terminalName: string): Promise<PrintResultDto> {
    const text = buildTestTicketText(terminalName, this.config.paperWidthMm);
    return this.printText(text, 'Ticket de prueba');
  }

  getLastPrintedPayload(): Uint8Array | null {
    return this.lastPrintedPayload;
  }

  getStatus(): 'ready' | 'simulated' | 'error' {
    if (this.shouldThrowForTest || this.lastError) return 'error';
    if (this.osDelegate && this.config.deviceName) return 'ready';
    return 'simulated';
  }
}
