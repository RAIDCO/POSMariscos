import type { Cents, Milli } from '../domain/money';
import type { PaymentMethod, PriceList } from '../domain/pricing';
import type { PrinterConfigDto, PrintResultDto, SystemPrinterDto } from './hardware-types';
import type {
  ClockPort,
  PinPort,
  PosRepositoryPort,
  ReceiptPrinterPort,
  RemovedCartLine,
} from './ports';
import { PinAuthorizationError, PinGuard } from './pin-guard';
import type { DateRangeInput } from './store-types';
import type {
  AdjustInventoryInput,
  AuditLogDto,
  BatchDto,
  BulkPriceUpdateInput,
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
  OrderDto,
  ProductDto,
  ProfitReportDto,
  ReceivePurchaseInput,
  SaleDto,
  SupplierDto,
  SyncResultDto,
  UpsertProductInput,
  VoidSaleInput,
  WorkerDto,
} from './types';

export { PinAuthorizationError };

export class PosService {
  private readonly pinGuard: PinGuard;
  private lastRemovedLine: RemovedCartLine | null = null;

  constructor(
    private readonly repo: PosRepositoryPort,
    pinPort: PinPort,
    private readonly printer: ReceiptPrinterPort,
    private readonly clock: ClockPort,
  ) {
    this.pinGuard = new PinGuard(repo, pinPort, clock);
  }

  private requirePin(
    pin: string | undefined,
    action: string,
    workerId: string | null,
    entity: string | null,
    entityId: string | null,
  ): void {
    this.pinGuard.require(pin, { action, workerId, entity, entityId });
  }

  listWorkers(): WorkerDto[] { return this.repo.listWorkers(); }
  createWorker(name: string): WorkerDto { return this.repo.createWorker(name); }
  listCategories(): CategoryDto[] { return this.repo.listCategories(); }
  createCategory(name: string): CategoryDto { return this.repo.createCategory(name); }
  listProducts(): ProductDto[] { return this.repo.listProducts(); }

  /** Changing the price of an existing product needs the PIN, like any other price change. */
  upsertProduct(input: UpsertProductInput): ProductDto {
    const current = input.id ? this.listProducts().find((p) => p.id === input.id) : undefined;
    const priceChanged =
      current !== undefined &&
      // Until somebody says the first price there is none to protect.
      current.retailPriceCents !== 0 &&
      (current.retailPriceCents !== input.retailPriceCents ||
        current.wholesalePriceCents !== input.wholesalePriceCents);
    if (!priceChanged) return this.repo.upsertProduct(input, this.clock.nowIso());

    this.requirePin(input.pin, 'product_price_change', input.workerId ?? null, 'product', current.id);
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

  bulkUpdatePrices(input: BulkPriceUpdateInput): ProductDto[] {
    this.requirePin(input.pin, 'bulk_price_update', input.workerId, 'products', null);
    this.repo.bulkUpdatePrices(input.updates, input.workerId, this.clock.nowIso());
    return this.listProducts();
  }

  listSuppliers(): SupplierDto[] { return this.repo.listSuppliers(); }
  createSupplier(name: string, phone: string | null): SupplierDto {
    return this.repo.createSupplier(name, phone, this.clock.nowIso());
  }
  listActiveBatches(): BatchDto[] { return this.repo.listActiveBatches(); }
  receivePurchase(input: ReceivePurchaseInput): { purchaseId: string; batchIds: string[] } {
    return this.repo.receivePurchase(input, this.clock.nowIso());
  }

  adjustInventory(input: AdjustInventoryInput): void {
    if (input.qtyDeltaMilli > 0 && input.reason !== 'count_fix') {
      throw new RangeError('Only a count can add stock');
    }
    const needsPin =
      input.reason === 'count_fix' ||
      (input.reason !== 'home_use' && Math.abs(input.qtyDeltaMilli) >= 5000);
    if (needsPin) {
      this.requirePin(input.pin, 'inventory_adjustment', input.workerId, 'product', input.productId);
    }
    this.repo.adjustInventory(input, needsPin, this.clock.nowIso());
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
    pin: string,
  ): CartDto {
    this.requirePin(pin, 'cart_line_price_override', workerId, 'cart_item', cartItemId);
    return this.repo.setCartItemPriceOverride(cartItemId, unitPriceOverrideCents, workerId, this.clock.nowIso());
  }
  removeCartItem(cartItemId: string): CartDto {
    this.lastRemovedLine = this.repo.getCartLine(cartItemId);
    return this.repo.removeCartItem(cartItemId, this.clock.nowIso());
  }
  /** Only the last removed line, and only once. Its special price already had the PIN. */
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
      input.printReceipt === false &&
      this.getPrinterConfig().openCashDrawer &&
      sale.payments.some((p) => p.method === 'cash');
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
    this.requirePin(input.pin, 'void_sale', input.workerId, 'sale', input.saleId);
    return this.repo.voidSaleTransaction(input.saleId, input.reason, input.workerId, this.clock.nowIso());
  }

  voidAndReloadSaleToCart(
    input: VoidSaleInput & { targetCartId: string },
  ): { voidedSale: SaleDto; cart: CartDto } {
    this.requirePin(input.pin, 'void_sale', input.workerId, 'sale', input.saleId);
    return this.repo.voidSaleIntoCart(input, this.clock.nowIso());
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

  async printCashCutTicket(cashCutId: string): Promise<PrintResultDto> {
    const cut = this.repo.listCashCuts().find((c) => c.id === cashCutId);
    if (!cut) throw new Error(`Cash cut ${cashCutId} not found`);
    return this.printer.printCashCut(cut);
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
      : { deviceName: null, paperWidthMm: 80, openCashDrawer: true };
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
  adjustFiadoBalance(customerId: string, deltaCents: Cents, reason: string, workerId: string, pin: string): CustomerDto {
    this.requirePin(pin, 'adjust_fiado_balance', workerId, 'customer', customerId);
    return this.repo.adjustFiadoBalance(customerId, deltaCents, reason, workerId, this.clock.nowIso());
  }

  listOrders(): OrderDto[] { return this.repo.listOrders(); }
  createOrder(input: { customerId: string | null; dueAt: string; note: string | null; items: { productId: string; qtyMilli: Milli }[] }): OrderDto {
    return this.repo.createOrder(input, this.clock.nowIso());
  }
  updateOrderStatus(orderId: string, status: 'pending' | 'completed' | 'cancelled'): OrderDto {
    return this.repo.updateOrderStatus(orderId, status, this.clock.nowIso());
  }
  loadOrderIntoCart(orderId: string, cartId: string): CartDto {
    return this.repo.loadOrderIntoCart(orderId, cartId, this.clock.nowIso());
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

  getProfitReport(pin: string, workerId: string, range?: DateRangeInput): ProfitReportDto {
    this.requirePin(pin, 'view_profit_report', workerId, 'reports', null);
    this.repo.recordAudit({
      action: 'view_profit_report',
      entity: 'reports',
      entityId: null,
      workerId,
      pinUsed: true,
      detail: { fromIso: range?.fromIso ?? null, toIso: range?.toIso ?? null },
      nowIso: this.clock.nowIso(),
    });
    return this.repo.getProfitReport(range);
  }
  listAuditLogs(limit?: number): AuditLogDto[] { return this.repo.listAuditLogs(limit); }
  getHealthStatus(): HealthStatusDto { return this.repo.getHealthStatus(this.printer.getStatus()); }
  createBackup(): { backupPath: string; createdAt: string } { return this.repo.createBackup(this.clock.nowIso()); }
  /** Uploads what is pending. Without a cloud configured it does nothing and everything waits. */
  syncPendingOutbox(): Promise<SyncResultDto> { return this.repo.syncPendingOutbox(this.clock.nowIso()); }

  async configureCloudSync(input: ConfigureCloudSyncInput): Promise<CloudSyncStatusDto> {
    this.requirePin(input.pin, 'configure_cloud_sync', input.workerId, 'settings', 'supabase_sync');
    const { pin: _pin, ...settings } = input;
    return this.repo.configureCloudSync(settings, this.clock.nowIso());
  }

  testCloudConnection(): Promise<CloudConnectionTestResultDto> {
    return this.repo.testCloudConnection();
  }
}
