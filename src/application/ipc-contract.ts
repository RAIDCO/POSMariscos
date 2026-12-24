import type { Cents, Milli } from '../domain/money';
import type { PaymentMethod, PriceList } from '../domain/pricing';
import type {
  PrinterConfigDto,
  PrintResultDto,
  SerialPortInfoDto,
  SystemPrinterDto,
} from './hardware-types';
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
  VoidSaleInput,
  WorkerDto,
} from './types';

export interface PosBootstrapData {
  workers: WorkerDto[];
  categories: CategoryDto[];
  products: ProductDto[];
  suppliers: SupplierDto[];
  batches: BatchDto[];
  carts: CartDto[];
  customers: CustomerDto[];
  orders: OrderDto[];
  sales: SaleDto[];
  activeCashCut: CashCutDto | null;
  cashCuts: CashCutDto[];
  health: HealthStatusDto;
  auditLogs: AuditLogDto[];
  fridges: FridgeDto[];
  stockMovements: StockMovementDto[];
  business: BusinessProfileDto;
  demoData: DemoDataStatusDto;
}

export interface PosApi {
  bootstrap(): Promise<PosBootstrapData>;

  // Workers & Carts (4+ Worker Tabs)
  createWorker(name: string): Promise<WorkerDto>;
  renameWorker(workerId: string, name: string): Promise<void>;
  archiveWorker(workerId: string): Promise<void>;
  setCartPriceList(cartId: string, priceList: PriceList): Promise<CartDto>;
  setCartCustomer(cartId: string, customerId: string | null): Promise<CartDto>;
  upsertCartItem(
    cartId: string,
    productId: string,
    presentationId: string | null,
    qtyMilli: Milli,
  ): Promise<CartDto>;
  setCartItemPriceOverride(
    cartItemId: string,
    unitPriceOverrideCents: Cents | null,
    workerId: string,
    pin: string,
  ): Promise<CartDto>;
  removeCartItem(cartItemId: string): Promise<CartDto>;
  undoRemoveCartItem(cartItemId: string): Promise<CartDto>;
  clearCart(cartId: string): Promise<CartDto>;

  // Sales
  completeSale(
    input: CompleteSaleInput,
  ): Promise<{ sale: SaleDto; printResult: { printed: boolean; error?: string | undefined } }>;
  voidSale(input: VoidSaleInput): Promise<SaleDto>;
  voidAndReloadSaleToCart(
    input: VoidSaleInput & { targetCartId: string },
  ): Promise<{ voidedSale: SaleDto; cart: CartDto }>;
  listSalesInRange(fromIso: string, toIso: string): Promise<SaleDto[]>;

  // Products, Categories & Daily Bulk Price Update
  createCategory(name: string): Promise<CategoryDto>;
  upsertProduct(input: UpsertProductInput): Promise<ProductDto>;
  bulkUpdatePrices(input: BulkPriceUpdateInput): Promise<ProductDto[]>;
  archiveProduct(productId: string, workerId: string, pin: string): Promise<void>;
  /** Photos as data URLs, by product id. */
  getProductPhotos(productIds: string[]): Promise<Record<string, string>>;
  prepareProduct(input: PrepareProductInput): Promise<ProductDto>;

  // Fridges
  saveFridge(input: { id?: string | undefined; name: string }): Promise<FridgeDto>;
  archiveFridge(fridgeId: string): Promise<void>;
  setProductFridge(productId: string, fridgeId: string | null): Promise<void>;

  // Purchases, Batches & Inventory Adjustments
  createSupplier(name: string, phone: string | null): Promise<SupplierDto>;
  receivePurchase(input: ReceivePurchaseInput): Promise<{ purchaseId: string; batchIds: string[] }>;
  adjustInventory(input: AdjustInventoryInput): Promise<void>;

  // Customers & Fiado
  upsertCustomer(input: {
    id?: string | undefined;
    name: string;
    phone?: string | null | undefined;
    alwaysWholesale: boolean;
  }): Promise<CustomerDto>;
  getCustomerLedger(customerId: string): Promise<FiadoLedgerEntryDto[]>;
  recordFiadoPayment(
    customerId: string,
    amountCents: Cents,
    method: Exclude<PaymentMethod, 'fiado'>,
  ): Promise<CustomerDto>;
  adjustFiadoBalance(
    customerId: string,
    deltaCents: Cents,
    reason: string,
    workerId: string,
    pin: string,
  ): Promise<CustomerDto>;

  // Orders / Reservations
  createOrder(input: {
    customerId: string | null;
    dueAt: string;
    note: string | null;
    items: { productId: string; qtyMilli: Milli }[];
  }): Promise<OrderDto>;
  updateOrderStatus(
    orderId: string,
    status: 'pending' | 'completed' | 'cancelled',
  ): Promise<OrderDto>;
  loadOrderIntoCart(orderId: string, cartId: string): Promise<CartDto>;

  // Cash Cuts & Reports
  openCashCut(workerId: string, openingCashCents: Cents): Promise<CashCutDto>;
  closeCashCut(cashCutId: string, countedCashCents: Cents): Promise<CashCutDto>;
  addCashMovement(input: {
    direction: 'in' | 'out';
    amountCents: Cents;
    concept: string;
    workerId: string;
  }): Promise<CashCutDto>;
  getProfitReport(pin: string, workerId: string, range: DateRangeInput): Promise<ProfitReportDto>;

  // Operations, Backup & Sync
  createBackup(): Promise<{ backupPath: string; createdAt: string }>;
  syncPendingOutbox(): Promise<SyncResultDto>;
  configureCloudSync(input: ConfigureCloudSyncInput): Promise<CloudSyncStatusDto>;
  testCloudConnection(): Promise<CloudConnectionTestResultDto>;
  changeManagerPin(currentPin: string, newPin: string): Promise<boolean>;
  saveBusinessProfile(profile: BusinessProfileDto): Promise<BusinessProfileDto>;
  clearDemoData(workerId: string, pin: string): Promise<{ backupPath: string }>;

  // Hardware: Thermal Printer & Electron Serial Picker
  listPrinters(): Promise<SystemPrinterDto[]>;
  getPrinterConfig(): Promise<PrinterConfigDto>;
  configurePrinter(config: PrinterConfigDto): Promise<PrinterConfigDto>;
  printTestTicket(): Promise<PrintResultDto>;
  reprintSaleTicket(saleId: string): Promise<PrintResultDto>;
  printCashCutTicket(cashCutId: string): Promise<PrintResultDto>;
  openCashDrawer(workerId: string): Promise<PrintResultDto>;
  chooseSerialPort?(portId: string): Promise<void>;
  onSerialPortPicker?(cb: (ports: SerialPortInfoDto[]) => void): () => void;
}

