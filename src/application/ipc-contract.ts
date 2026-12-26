import type { Cents, Milli } from '../domain/money';
import type { PaymentMethod, PriceList } from '../domain/pricing';
import type {
  PrinterConfigDto,
  PrintResultDto,
  SerialPortInfoDto,
  SystemPrinterDto,
} from './hardware-types';
import type { OwnerDto } from './pin-guard';
import type { DateRangeInput, DemoDataStatusDto } from './store-types';
import type {
  AdjustInventoryInput,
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
  PrepareProductInput,
  ProductDto,
  ProfitReportDto,
  ReceivePurchaseInput,
  SaleDto,
  SyncResultDto,
  UpsertProductInput,
  VoidSaleInput,
  WorkerDto,
} from './types';

export interface PosBootstrapData {
  workers: WorkerDto[];
  categories: CategoryDto[];
  products: ProductDto[];
  carts: CartDto[];
  customers: CustomerDto[];
  activeCashCut: CashCutDto | null;
  cashCuts: CashCutDto[];
  health: HealthStatusDto;
  owner: OwnerDto;
  demoData: DemoDataStatusDto;
}

export interface PosApi {
  bootstrap(): Promise<PosBootstrapData>;

  /** Fails unless it is the passcode. From then on the owner's methods work, until leaving. */
  enterAsOwner(pin: string): Promise<void>;
  leaveOwner(): Promise<void>;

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
    /** Not needed while the owner is inside. */
    pin?: string,
  ): Promise<CartDto>;
  removeCartItem(cartItemId: string): Promise<CartDto>;
  undoRemoveCartItem(cartItemId: string): Promise<CartDto>;
  clearCart(cartId: string): Promise<CartDto>;

  // Sales
  completeSale(
    input: CompleteSaleInput,
  ): Promise<{ sale: SaleDto; printResult: { printed: boolean; error?: string | undefined } }>;
  voidSale(input: VoidSaleInput): Promise<SaleDto>;
  listSalesInRange(fromIso: string, toIso: string): Promise<SaleDto[]>;

  // Products & stock
  createCategory(name: string): Promise<CategoryDto>;
  upsertProduct(input: UpsertProductInput): Promise<ProductDto>;
  archiveProduct(productId: string, workerId: string): Promise<void>;
  /** Photos as data URLs, by product id. */
  getProductPhotos(productIds: string[]): Promise<Record<string, string>>;
  prepareProduct(input: PrepareProductInput): Promise<ProductDto>;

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
  ): Promise<CustomerDto>;

  // Cash Cuts & Reports
  openCashCut(workerId: string, openingCashCents: Cents): Promise<CashCutDto>;
  closeCashCut(cashCutId: string, countedCashCents: Cents): Promise<CashCutDto>;
  addCashMovement(input: {
    direction: 'in' | 'out';
    amountCents: Cents;
    concept: string;
    workerId: string;
  }): Promise<CashCutDto>;
  getProfitReport(range: DateRangeInput): Promise<ProfitReportDto>;

  // Operations, Backup & Sync
  syncPendingOutbox(): Promise<SyncResultDto>;
  configureCloudSync(input: ConfigureCloudSyncInput): Promise<CloudSyncStatusDto>;
  testCloudConnection(): Promise<CloudConnectionTestResultDto>;
  changeManagerPin(currentPin: string, newPin: string): Promise<boolean>;
  clearDemoData(workerId: string): Promise<{ backupPath: string }>;

  // Hardware: Thermal Printer & Electron Serial Picker
  listPrinters(): Promise<SystemPrinterDto[]>;
  getPrinterConfig(): Promise<PrinterConfigDto>;
  configurePrinter(config: PrinterConfigDto): Promise<PrinterConfigDto>;
  printTestTicket(): Promise<PrintResultDto>;
  reprintSaleTicket(saleId: string): Promise<PrintResultDto>;
  openCashDrawer(workerId: string): Promise<PrintResultDto>;
  chooseSerialPort?(portId: string): Promise<void>;
  onSerialPortPicker?(cb: (ports: SerialPortInfoDto[]) => void): () => void;
}

