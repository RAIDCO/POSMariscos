import type { Cents, Milli } from '../domain/money';
import type { PaymentMethod, PriceList } from '../domain/pricing';
import type { PrinterConfigDto, PrintResultDto, SystemPrinterDto } from './hardware-types';
import type {
  ClockPort,
  PosRepositoryPort,
  ReceiptPrinterPort,
  RemovedCartLine,
} from './ports';
import type { PinGuard } from './pin-guard';
import type { DateRangeInput } from './store-types';
import type {
  AdjustInventoryInput,
  AuditLogDto,
  CartDto,
  CashCutDto,
  CategoryDto,
  CloudConnectionTestResultDto,
  CloudSyncStatusDto,
  CompleteSaleInput,
  ConfigureCloudSyncInput,
  CustomerDto,
  FiadoLedgerEntryDto,
  HealthStatusDto,
  ProductDto,
  ProfitReportDto,
  ReceivePurchaseInput,
  SaleDto,
  SyncResultDto,
  UpsertProductInput,
  VoidSaleInput,
  WorkerDto,
} from './types';

/**
 * What the shop does. Who may ask for each thing is decided at the door (rpc-client.ts), except
 * the special price, which the counter can get with the passcode.
 */
export class PosService {
  private lastRemovedLine: RemovedCartLine | null = null;

  constructor(
    private readonly repo: PosRepositoryPort,
    private readonly guard: PinGuard,
    private readonly printer: ReceiptPrinterPort,
    private readonly clock: ClockPort,
  ) {}

  listWorkers(): WorkerDto[] { return this.repo.listWorkers(); }
  createWorker(name: string): WorkerDto { return this.repo.createWorker(name); }
  listCategories(): CategoryDto[] { return this.repo.listCategories(); }
  createCategory(name: string): CategoryDto { return this.repo.createCategory(name); }
  listProducts(): ProductDto[] { return this.repo.listProducts(); }

  /** A new price or a corrected count leaves a trace of what there was before. */
  upsertProduct(input: UpsertProductInput): ProductDto {
    const current = input.id ? this.listProducts().find((p) => p.id === input.id) : undefined;
    const priceChanged =
      current !== undefined &&
      // Before the first price there was none to remember.
      current.retailPriceCents !== 0 &&
      (current.retailPriceCents !== input.retailPriceCents ||
        current.wholesalePriceCents !== input.wholesalePriceCents);
    if (!priceChanged) return this.repo.upsertProduct(input, this.clock.nowIso());

    const saved = this.repo.upsertProduct(input, this.clock.nowIso());
    this.repo.recordAudit({
      action: 'product_price_change',
      entity: 'product',
      entityId: current.id,
      workerId: input.workerId ?? null,
      pinUsed: true,
      detail: {
        before: { retail: current.retailPriceCents, wholesale: current.wholesalePriceCents },
        after: { retail: saved.retailPriceCents, wholesale: saved.wholesalePriceCents },
      },
      nowIso: this.clock.nowIso(),
    });
    return saved;
  }

  receivePurchase(input: ReceivePurchaseInput): { purchaseId: string; batchIds: string[] } {
    return this.repo.receivePurchase(input, this.clock.nowIso());
  }

  adjustInventory(input: AdjustInventoryInput): void {
    if (input.qtyDeltaMilli > 0 && input.reason !== 'count_fix') {
      throw new RangeError('Only a count can add stock');
    }
    this.repo.adjustInventory(input, this.clock.nowIso());
  }

  listCarts(): CartDto[] { return this.repo.listCarts(); }
  setCartPriceList(cartId: string, priceList: PriceList): CartDto {
    return this.repo.setCartPriceList(cartId, priceList, this.clock.nowIso());
  }
  setCartCustomer(cartId: string, customerId: string | null): CartDto {
    return this.repo.setCartCustomer(cartId, customerId, this.clock.nowIso());
  }
  upsertCartItem(cartId: string, productId: string, presentationId: string | null, qtyMilli: Milli): CartDto {
    return this.repo.upsertCartItem(cartId, productId, presentationId, qtyMilli, this.clock.nowIso());
  }
  setCartItemPriceOverride(
    cartItemId: string,
    unitPriceOverrideCents: Cents | null,
    workerId: string,
    pin?: string,
  ): CartDto {
    this.guard.authorize(pin, {
      action: 'cart_line_price_override', workerId, entity: 'cart_item', entityId: cartItemId,
    });
    return this.repo.setCartItemPriceOverride(cartItemId, unitPriceOverrideCents, workerId, this.clock.nowIso());
  }
  removeCartItem(cartItemId: string): CartDto {
    this.lastRemovedLine = this.repo.getCartLine(cartItemId);
    return this.repo.removeCartItem(cartItemId, this.clock.nowIso());
  }
  /** Only the last removed line, and only once. Its special price was already allowed. */
  undoRemoveCartItem(cartItemId: string): CartDto {
    const line = this.lastRemovedLine;
    if (line?.id !== cartItemId) throw new Error('Nothing to undo');
    this.lastRemovedLine = null;
    return this.repo.restoreCartLine(line, this.clock.nowIso());
  }
  clearCart(cartId: string): CartDto { return this.repo.clearCart(cartId, this.clock.nowIso()); }

  async completeSale(
    input: CompleteSaleInput,
  ): Promise<{ sale: SaleDto; printResult: { printed: boolean; error?: string | undefined } }> {
    const sale = this.repo.completeSaleTransaction(input, this.clock.nowIso());
    let printResult: { printed: boolean; error?: string | undefined } = { printed: false };
    const drawerOnly =
      input.printReceipt === false && sale.payments.some((p) => p.method === 'cash');
    if (input.printReceipt !== false || drawerOnly) {
      try {
        if (drawerOnly) await this.printer.openCashDrawer?.();
        else printResult = await this.printer.printSaleReceipt(sale);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        printResult = { printed: false, error: msg };
        this.repo.recordAudit({
          action: 'printer_failure',
          entity: 'sale',
          entityId: sale.id,
          workerId: sale.workerId,
          pinUsed: false,
          detail: { error: msg },
          nowIso: this.clock.nowIso(),
        });
      }
    }
    return { sale, printResult };
  }

  voidSale(input: VoidSaleInput): SaleDto {
    return this.repo.voidSaleTransaction(input.saleId, input.reason, input.workerId, this.clock.nowIso());
  }

  async reprintSaleTicket(saleId: string): Promise<PrintResultDto> {
    const sale = this.repo.getSaleById(saleId);
    if (!sale) throw new Error(`Sale ${saleId} not found`);
    try {
      return await this.printer.printSaleReceipt(sale);
    } catch (err) {
      return { printed: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  async printTestTicket(): Promise<PrintResultDto> {
    if (!this.printer.printTestTicket) {
      return { printed: false, error: 'Impresora en modo simulado' };
    }
    const { name } = this.repo.getTerminalInfo();
    return this.printer.printTestTicket(name);
  }

  listPrinters(): Promise<SystemPrinterDto[]> {
    return this.printer.listPrinters ? this.printer.listPrinters() : Promise.resolve([]);
  }

  getPrinterConfig(): PrinterConfigDto {
    return this.printer.getConfig
      ? this.printer.getConfig()
      : { deviceName: null, paperWidthMm: 80 };
  }

  configurePrinter(config: PrinterConfigDto): PrinterConfigDto {
    this.printer.configure?.(config);
    return this.getPrinterConfig();
  }

  listSales(limit?: number): SaleDto[] { return this.repo.listSales(limit); }
  listSalesInRange(fromIso: string, toIso: string): SaleDto[] {
    return this.repo.listSalesInRange(fromIso, toIso);
  }
  listCustomers(): CustomerDto[] { return this.repo.listCustomers(); }
  upsertCustomer(input: { id?: string | undefined; name: string; phone?: string | null | undefined; alwaysWholesale: boolean }): CustomerDto {
    return this.repo.upsertCustomer(input, this.clock.nowIso());
  }
  getCustomerLedger(customerId: string): FiadoLedgerEntryDto[] { return this.repo.getCustomerLedger(customerId); }
  recordFiadoPayment(customerId: string, amountCents: Cents, method: Exclude<PaymentMethod, 'fiado'>): CustomerDto {
    return this.repo.recordFiadoPayment(customerId, amountCents, method, this.clock.nowIso());
  }
  adjustFiadoBalance(customerId: string, deltaCents: Cents, reason: string, workerId: string): CustomerDto {
    return this.repo.adjustFiadoBalance(customerId, deltaCents, reason, workerId, this.clock.nowIso());
  }

  getActiveCashCut(): CashCutDto | null { return this.repo.getActiveCashCut(); }
  listCashCuts(): CashCutDto[] { return this.repo.listCashCuts(); }
  openCashCut(workerId: string, openingCashCents: Cents): CashCutDto {
    return this.repo.openCashCut(workerId, openingCashCents, this.clock.nowIso());
  }
  closeCashCut(cashCutId: string, countedCashCents: Cents): CashCutDto {
    return this.repo.closeCashCut(cashCutId, countedCashCents, this.clock.nowIso());
  }

  addCashMovement(input: {
    direction: 'in' | 'out';
    amountCents: Cents;
    concept: string;
    workerId: string;
  }): CashCutDto {
    return this.repo.addCashMovement(input, this.clock.nowIso());
  }

  getProfitReport(range?: DateRangeInput): ProfitReportDto { return this.repo.getProfitReport(range); }
  listAuditLogs(limit?: number): AuditLogDto[] { return this.repo.listAuditLogs(limit); }
  getHealthStatus(): HealthStatusDto { return this.repo.getHealthStatus(this.printer.getStatus()); }
  createBackup(): { backupPath: string; createdAt: string } { return this.repo.createBackup(this.clock.nowIso()); }
  /** Uploads what is pending. Without a cloud configured it does nothing and everything waits. */
  syncPendingOutbox(): Promise<SyncResultDto> { return this.repo.syncPendingOutbox(this.clock.nowIso()); }

  configureCloudSync(input: ConfigureCloudSyncInput): Promise<CloudSyncStatusDto> {
    return this.repo.configureCloudSync(input, this.clock.nowIso());
  }

  testCloudConnection(): Promise<CloudConnectionTestResultDto> {
    return this.repo.testCloudConnection();
  }
}
