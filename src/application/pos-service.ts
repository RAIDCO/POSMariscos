import type { Cents, Milli } from '../domain/money';
import type { PaymentMethod, PriceList } from '../domain/pricing';
import type { PrinterConfigDto, PrintResultDto, SystemPrinterDto } from './hardware-types';
import type { ClockPort, PinPort, PosRepositoryPort, ReceiptPrinterPort } from './ports';
import { formatCashCutTicketText } from './ticket-format';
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

export class PinAuthorizationError extends Error {
  constructor(
    message: string,
    public readonly lockedUntilIso?: string | undefined,
  ) {
    super(message);
    this.name = 'PinAuthorizationError';
  }
}

export class PosService {
  constructor(
    private readonly repo: PosRepositoryPort,
    private readonly pinPort: PinPort,
    private readonly printer: ReceiptPrinterPort,
    private readonly clock: ClockPort,
  ) {}

  private requirePin(
    pin: string | undefined,
    action: string,
    workerId: string | null,
    entity: string | null,
    entityId: string | null,
  ): void {
    const nowIso = this.clock.nowIso();
    if (!pin) {
      this.repo.recordAudit({
        action: `${action}:denied_missing_pin`,
        entity,
        entityId,
        workerId,
        pinUsed: false,
        detail: { reason: 'missing_pin' },
        nowIso,
      });
      throw new PinAuthorizationError('Manager PIN is required for this action');
    }

    const res = this.pinPort.verifyPin(pin);
    if (!res.ok) {
      this.repo.recordAudit({
        action: `${action}:denied_invalid_pin`,
        entity,
        entityId,
        workerId,
        pinUsed: false,
        detail: {
          reason: res.lockedUntilIso ? 'locked_out' : 'wrong_pin',
          lockedUntilIso: res.lockedUntilIso ?? null,
        },
        nowIso,
      });
      throw new PinAuthorizationError(
        res.lockedUntilIso
          ? `PIN locked due to failed attempts until ${res.lockedUntilIso}`
          : 'Invalid manager PIN',
        res.lockedUntilIso,
      );
    }
  }

  listWorkers(): WorkerDto[] { return this.repo.listWorkers(); }
  createWorker(name: string): WorkerDto { return this.repo.createWorker(name); }
  listCategories(): CategoryDto[] { return this.repo.listCategories(); }
  createCategory(name: string): CategoryDto { return this.repo.createCategory(name); }
  listProducts(): ProductDto[] { return this.repo.listProducts(this.clock.nowMs()); }

  upsertProduct(input: UpsertProductInput): ProductDto {
    return this.repo.upsertProduct(input, this.clock.nowIso(), this.clock.nowMs());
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
  listActiveBatches(): BatchDto[] { return this.repo.listActiveBatches(this.clock.nowMs()); }
  receivePurchase(input: ReceivePurchaseInput): { purchaseId: string; batchIds: string[] } {
    return this.repo.receivePurchase(input, this.clock.nowIso());
  }

  adjustInventory(input: AdjustInventoryInput): void {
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
  removeCartItem(cartItemId: string): CartDto { return this.repo.removeCartItem(cartItemId, this.clock.nowIso()); }
  clearCart(cartId: string): CartDto { return this.repo.clearCart(cartId, this.clock.nowIso()); }

  async completeSale(
    input: CompleteSaleInput,
  ): Promise<{ sale: SaleDto; printResult: { printed: boolean; error?: string | undefined } }> {
    const sale = this.repo.completeSaleTransaction(input, this.clock.nowIso());
    let printResult: { printed: boolean; error?: string | undefined } = { printed: false };
    if (input.printReceipt !== false) {
      try {
        printResult = await this.printer.printSaleReceipt(sale);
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
    const existing = this.repo.getSaleById(input.saleId);
    if (!existing) throw new Error(`Sale ${input.saleId} not found`);
    const voidedSale = this.voidSale(input);
    const nowIso = this.clock.nowIso();
    let cart = this.repo.clearCart(input.targetCartId, nowIso);
    if (existing.customerId) {
      cart = this.repo.setCartCustomer(input.targetCartId, existing.customerId, nowIso);
    }
    cart = this.repo.setCartPriceList(input.targetCartId, existing.priceList, nowIso);
    for (const item of existing.items) {
      cart = this.repo.upsertCartItem(input.targetCartId, item.productId, item.presentationId, item.qtyMilli, nowIso);
    }
    return { voidedSale, cart };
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
    if (!this.printer.printText) {
      return { printed: false, error: 'Impresión de corte no disponible' };
    }
    return this.printer.printText(formatCashCutTicketText(cut), 'Corte de caja');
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

  getProfitReport(pin: string, workerId: string): ProfitReportDto {
    this.requirePin(pin, 'view_profit_report', workerId, 'reports', null);
    this.repo.recordAudit({
      action: 'view_profit_report',
      entity: 'reports',
      entityId: null,
      workerId,
      pinUsed: true,
      detail: {},
      nowIso: this.clock.nowIso(),
    });
    return this.repo.getProfitReport();
  }
  listAuditLogs(limit?: number): AuditLogDto[] { return this.repo.listAuditLogs(limit); }
  getHealthStatus(): HealthStatusDto { return this.repo.getHealthStatus(this.printer.getStatus()); }
  createBackup(): { backupPath: string; createdAt: string } { return this.repo.createBackup(this.clock.nowIso()); }
  /** Pushes pending outbox rows to Supabase when configured; otherwise to the local replica. */
  syncPendingOutbox(): Promise<SyncResultDto> { return this.repo.syncPendingOutbox(this.clock.nowIso()); }

  configureCloudSync(input: ConfigureCloudSyncInput): CloudSyncStatusDto {
    this.requirePin(input.pin, 'configure_cloud_sync', input.workerId, 'settings', 'supabase_sync');
    if (!this.repo.configureCloudSync) throw new Error('Cloud sync configuration not supported');
    return this.repo.configureCloudSync(input.supabaseUrl, input.supabaseAnonKey, input.workerId, this.clock.nowIso());
  }

  async testCloudConnection(): Promise<CloudConnectionTestResultDto> {
    if (!this.repo.testCloudConnection) {
      return { ok: true, mode: 'local_replica', latencyMs: 0, message: 'Réplica local en memoria activa.' };
    }
    return this.repo.testCloudConnection();
  }
}
