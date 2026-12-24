import type { Cents, Milli } from '../domain/money';
import type { PaymentMethod, PriceList } from '../domain/pricing';
import type { PrinterConfigDto, PrintResultDto, SystemPrinterDto } from './hardware-types';
import type {
  BusinessProfileDto,
  DateRangeInput,
  DemoDataStatusDto,
  FridgeDto,
  StockMovementDto,
} from './store-types';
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
  PrepareProductInput,
  ProductDto,
  ProfitReportDto,
  ReceivePurchaseInput,
  SaleDto,
  SupplierDto,
  SyncResultDto,
  UpsertProductInput,
  WorkerDto,
} from './types';

export interface ClockPort {
  nowIso(): string;
  nowMs(): number;
}

export interface IdGenPort {
  nextId(): string;
}

export interface PinVerificationResult {
  ok: boolean;
  lockedUntilIso?: string | undefined;
  remainingAttempts?: number | undefined;
}

export interface PinPort {
  verifyPin(pin: string): PinVerificationResult;
  changePin(currentPin: string, newPin: string): boolean;
}

export interface ReceiptPrinterPort {
  printSaleReceipt(sale: SaleDto): Promise<PrintResultDto>;
  printCashCut(cut: CashCutDto): Promise<PrintResultDto>;
  printTestTicket?(terminalName: string): Promise<PrintResultDto>;
  openCashDrawer?(): Promise<PrintResultDto>;
  setBusinessProfile?(profile: BusinessProfileDto): void;
  getConfig?(): PrinterConfigDto;
  configure?(config: PrinterConfigDto): void;
  listPrinters?(): Promise<SystemPrinterDto[]>;
  getStatus(): 'ready' | 'simulated' | 'error';
}

export interface RemovedCartLine {
  id: string;
  cartId: string;
  productId: string;
  presentationId: string | null;
  qtyMilli: Milli;
  unitPriceOverrideCents: Cents | null;
}

export interface PosRepositoryPort {
  // Terminal & Workers
  getTerminalInfo(): { id: string; name: string };
  listWorkers(): WorkerDto[];
  createWorker(name: string): WorkerDto;

  // Categories & Products
  listCategories(): CategoryDto[];
  createCategory(name: string): CategoryDto;
  listProducts(): ProductDto[];
  upsertProduct(input: UpsertProductInput, nowIso: string): ProductDto;
  bulkUpdatePrices(
    updates: BulkPriceUpdateInput['updates'],
    workerId: string,
    nowIso: string,
  ): void;

  // Suppliers, Purchases & Batches
  listSuppliers(): SupplierDto[];
  createSupplier(name: string, phone: string | null, nowIso: string): SupplierDto;
  listActiveBatches(): BatchDto[];
  receivePurchase(input: ReceivePurchaseInput, nowIso: string): { purchaseId: string; batchIds: string[] };
  adjustInventory(
    input: AdjustInventoryInput,
    pinUsed: boolean,
    nowIso: string,
  ): void;

  // Carts (Worker Tabs)
  listCarts(): CartDto[];
  setCartPriceList(cartId: string, priceList: PriceList, nowIso: string): CartDto;
  setCartCustomer(cartId: string, customerId: string | null, nowIso: string): CartDto;
  upsertCartItem(
    cartId: string,
    productId: string,
    presentationId: string | null,
    qtyMilli: Milli,
    nowIso: string,
  ): CartDto;
  setCartItemPriceOverride(
    cartItemId: string,
    unitPriceOverrideCents: Cents | null,
    workerId: string,
    nowIso: string,
  ): CartDto;
  removeCartItem(cartItemId: string, nowIso: string): CartDto;
  getCartLine(cartItemId: string): RemovedCartLine | null;
  restoreCartLine(line: RemovedCartLine, nowIso: string): CartDto;
  clearCart(cartId: string, nowIso: string): CartDto;

  // Sales
  completeSaleTransaction(
    input: CompleteSaleInput,
    nowIso: string,
  ): SaleDto;
  voidSaleTransaction(
    saleId: string,
    reason: string,
    workerId: string,
    nowIso: string,
  ): SaleDto;
  voidSaleIntoCart(
    input: { saleId: string; reason: string; workerId: string; targetCartId: string },
    nowIso: string,
  ): { voidedSale: SaleDto; cart: CartDto };
  listSales(limit?: number): SaleDto[];
  listSalesInRange(fromIso: string, toIso: string): SaleDto[];
  getSaleById(saleId: string): SaleDto | null;

  // Customers & Fiado
  listCustomers(): CustomerDto[];
  upsertCustomer(
    input: { id?: string | undefined; name: string; phone?: string | null | undefined; alwaysWholesale: boolean },
    nowIso: string,
  ): CustomerDto;
  getCustomerLedger(customerId: string): FiadoLedgerEntryDto[];
  recordFiadoPayment(
    customerId: string,
    amountCents: Cents,
    method: Exclude<PaymentMethod, 'fiado'>,
    nowIso: string,
  ): CustomerDto;
  adjustFiadoBalance(
    customerId: string,
    deltaCents: Cents,
    reason: string,
    workerId: string,
    nowIso: string,
  ): CustomerDto;

  // Orders / Reservations
  listOrders(): OrderDto[];
  createOrder(
    input: {
      customerId: string | null;
      dueAt: string;
      note: string | null;
      items: { productId: string; qtyMilli: Milli }[];
    },
    nowIso: string,
  ): OrderDto;
  updateOrderStatus(
    orderId: string,
    status: 'pending' | 'completed' | 'cancelled',
    nowIso: string,
  ): OrderDto;
  loadOrderIntoCart(orderId: string, cartId: string, nowIso: string): CartDto;

  // Cash Cuts
  getActiveCashCut(): CashCutDto | null;
  listCashCuts(): CashCutDto[];
  openCashCut(workerId: string, openingCashCents: Cents, nowIso: string): CashCutDto;
  closeCashCut(cashCutId: string, countedCashCents: Cents, nowIso: string): CashCutDto;
  addCashMovement(
    input: { direction: 'in' | 'out'; amountCents: Cents; concept: string; workerId: string },
    nowIso: string,
  ): CashCutDto;

  // Reports, Audit & Health
  getProfitReport(range?: DateRangeInput): ProfitReportDto;
  listAuditLogs(limit?: number): AuditLogDto[];
  recordAudit(entry: {
    action: string;
    entity: string | null;
    entityId: string | null;
    workerId: string | null;
    pinUsed: boolean;
    detail: Record<string, unknown>;
    nowIso: string;
  }): void;
  getHealthStatus(printerStatus: 'ready' | 'simulated' | 'error'): HealthStatusDto;
  createBackup(nowIso: string): { backupPath: string; createdAt: string };
  syncPendingOutbox(nowIso: string): Promise<SyncResultDto>;
  configureCloudSync(
    input: Omit<ConfigureCloudSyncInput, 'pin'>,
    nowIso: string,
  ): Promise<CloudSyncStatusDto>;
  testCloudConnection(): Promise<CloudConnectionTestResultDto>;
}

/** How the store is arranged: fridges, people, ticket data, the stock log and sample data. */
export interface StoreRepositoryPort {
  listFridges(): FridgeDto[];
  saveFridge(input: { id?: string | undefined; name: string }, nowIso: string): FridgeDto;
  archiveFridge(fridgeId: string, nowIso: string): void;
  setProductFridge(productId: string, fridgeId: string | null, nowIso: string): void;
  archiveProduct(productId: string, nowIso: string): void;
  getProductPhotos(productIds: readonly string[]): Record<string, string>;
  prepareProduct(input: PrepareProductInput, nowIso: string): void;
  renameWorker(workerId: string, name: string, nowIso: string): void;
  archiveWorker(workerId: string, nowIso: string): void;
  getBusinessProfile(): BusinessProfileDto;
  saveBusinessProfile(profile: BusinessProfileDto, nowIso: string): BusinessProfileDto;
  listStockMovements(limit: number): StockMovementDto[];
  getDemoDataStatus(): DemoDataStatusDto;
  clearDemoData(): void;
}
