import {
  type PrinterConfigDto,
  type PrintResultDto,
  resolvePrintMethod,
  type SystemPrinterDto,
} from '../../application/hardware-types';
import type { ReceiptPrinterPort } from '../../application/ports';
import type { BusinessProfileDto } from '../../application/store-types';
import {
  buildCashCutTicket,
  buildSaleTicket,
  buildTestTicket,
  renderTicketText,
  TICKET_COLUMNS,
  type TicketLine,
} from '../../application/ticket-format';
import type { CashCutDto, SaleDto } from '../../application/types';
import { buildDrawerPulse, buildEscPosTicket } from './escpos';

export interface OsPrinterDelegate {
  listPrinters(): Promise<SystemPrinterDto[]>;
  /** Normal Windows job through the printer's driver. */
  printText(text: string, config: PrinterConfigDto, title: string): Promise<void>;
  /** Raw bytes straight to the printer. */
  sendRaw?(data: Uint8Array, deviceName: string, title: string): Promise<void>;
}

const NO_PRINTER = 'No hay impresora elegida. Elígela en Ajustes, Equipo.';

export class EscPosReceiptPrinter implements ReceiptPrinterPort {
  private config: PrinterConfigDto = { deviceName: null, paperWidthMm: 80, openCashDrawer: true };
  private profile: BusinessProfileDto | undefined;
  private osDelegate: OsPrinterDelegate | null = null;
  private lastError: string | null = null;

  constructor(private readonly shouldThrowForTest = false) {}

  attachOsDelegate(delegate: OsPrinterDelegate): void {
    this.osDelegate = delegate;
  }

  setBusinessProfile(profile: BusinessProfileDto): void {
    this.profile = profile;
  }

  getConfig(): PrinterConfigDto {
    return { ...this.config };
  }

  configure(config: PrinterConfigDto): void {
    this.config = {
      deviceName: config.deviceName?.trim() || null,
      paperWidthMm: config.paperWidthMm === 58 ? 58 : 80,
      openCashDrawer: Boolean(config.openCashDrawer),
      ...(config.method ? { method: config.method } : {}),
    };
    this.lastError = null;
  }

  async listPrinters(): Promise<SystemPrinterDto[]> {
    return this.osDelegate ? this.osDelegate.listPrinters() : [];
  }

  /** Throws when a chosen printer fails, so the sale can record the problem and carry on. */
  async printSaleReceipt(sale: SaleDto): Promise<PrintResultDto> {
    if (this.shouldThrowForTest) {
      throw new Error('Thermal printer disconnected (USB/COM error)');
    }
    const hasCash = sale.payments.some((p) => p.method === 'cash');
    const result = await this.print(
      buildSaleTicket(sale, this.profile),
      `Ticket ${sale.folio}`,
      this.config.openCashDrawer && hasCash && sale.status === 'completed',
    );
    if (!result.printed && result.error !== NO_PRINTER) throw new Error(result.error);
    return result;
  }

  printCashCut(cut: CashCutDto): Promise<PrintResultDto> {
    return this.print(buildCashCutTicket(cut, this.profile), 'Corte de caja', false);
  }

  printTestTicket(_terminalName: string): Promise<PrintResultDto> {
    const profile = this.profile ?? { name: 'Mariscos', phone: '', address: '', footer: '' };
    const lines = buildTestTicket(profile, this.config.paperWidthMm, new Date().toISOString());
    return this.print(lines, 'Ticket de prueba', false);
  }

  async openCashDrawer(): Promise<PrintResultDto> {
    const { deviceName } = this.config;
    if (!deviceName || !this.osDelegate) return { printed: false, error: NO_PRINTER };
    if (!this.osDelegate.sendRaw || resolvePrintMethod(this.config) === 'driver') {
      return { printed: false, error: 'El cajón solo se abre con una impresora de tickets.' };
    }
    return this.attempt(this.osDelegate.sendRaw(buildDrawerPulse(), deviceName, 'Abrir cajón'));
  }

  private async print(
    lines: readonly TicketLine[],
    title: string,
    kickDrawer: boolean,
  ): Promise<PrintResultDto> {
    const { deviceName, paperWidthMm } = this.config;
    if (!deviceName || !this.osDelegate) return { printed: false, error: NO_PRINTER };

    if (this.osDelegate.sendRaw && resolvePrintMethod(this.config) === 'direct') {
      const data = buildEscPosTicket(lines, { paperWidthMm, openCashDrawer: kickDrawer });
      return this.attempt(this.osDelegate.sendRaw(data, deviceName, title));
    }
    const text = renderTicketText(lines, TICKET_COLUMNS[paperWidthMm]);
    return this.attempt(this.osDelegate.printText(text, this.config, title));
  }

  private async attempt(job: Promise<void>): Promise<PrintResultDto> {
    try {
      await job;
      this.lastError = null;
      return { printed: true };
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      return { printed: false, error: this.lastError };
    }
  }

  getStatus(): 'ready' | 'simulated' | 'error' {
    if (this.shouldThrowForTest || this.lastError) return 'error';
    return this.osDelegate && this.config.deviceName ? 'ready' : 'simulated';
  }
}
