import type { BaseUnit } from '../domain/format';
import type { Cents, Milli } from '../domain/money';
import type { PaymentMethod, PriceList } from '../domain/pricing';

export type AdjustmentReason = 'home_use' | 'shrinkage' | 'count_fix' | 'other';

export interface WorkerDto {
  id: string;
  name: string;
  active: boolean;
}

export interface CategoryDto {
  id: string;
  name: string;
}

export interface PresentationDto {
  id: string;
  productId: string;
  name: string;
  qtyMilli: Milli | null;
  barcode: string | null;
}

export interface ProductDto {
  id: string;
  name: string;
  barcode: string | null;
  categoryId: string | null;
  categoryName: string | null;
  baseUnit: BaseUnit;
  retailPriceCents: Cents;
  wholesalePriceCents: Cents;
  minStockMilli: Milli;
  maxDaysInStock: number | null;
  fastKey: boolean;
  active: boolean;
  stockMilli: Milli;
  oldestBatchReceivedAt: string | null;
  daysInFridge: number | null;
  isAgingAlert: boolean;
  isLowStockAlert: boolean;
  nearestExpiryAt: string | null;
  latestCostPerUnitCents: Cents | null;
  presentations: PresentationDto[];
}

export interface BatchDto {
  id: string;
  productId: string;
  productName: string;
  baseUnit: BaseUnit;
  purchaseId: string | null;
  presentationId: string | null;
  presentationName: string | null;
  receivedAt: string;
  expiresAt: string | null;
  initialQtyMilli: Milli;
  remainingQtyMilli: Milli;
  costTotalCents: Cents;
  costPerUnitCents: Cents;
  daysInStock: number;
  isAging: boolean;
}

export interface SupplierDto {
  id: string;
  name: string;
  phone: string | null;
}

export interface CustomerDto {
  id: string;
  name: string;
  phone: string | null;
  alwaysWholesale: boolean;
  fiadoBalanceCents: Cents;
}

export interface FiadoLedgerEntryDto {
  id: string;
  customerId: string;
  saleId: string | null;
  kind: 'charge' | 'payment' | 'adjustment';
  amountCents: Cents;
  method: 'cash' | 'transfer' | 'card' | null;
  createdAt: string;
}

export interface CartItemDto {
  id: string;
  cartId: string;
  productId: string;
  productName: string;
  baseUnit: BaseUnit;
  presentationId: string | null;
  presentationName: string | null;
  qtyMilli: Milli;
  retailPriceCents: Cents;
  wholesalePriceCents: Cents;
  unitPriceOverrideCents: Cents | null;
  effectiveUnitPriceCents: Cents;
  lineTotalCents: Cents;
  availableStockMilli: Milli;
}

export interface CartDto {
  id: string;
  workerId: string;
  workerName: string;
  customerId: string | null;
  customerName: string | null;
  customerAlwaysWholesale: boolean;
  priceList: PriceList;
  items: CartItemDto[];
  totalCents: Cents;
}

export interface SaleItemBatchDto {
  batchId: string;
  qtyMilli: Milli;
  unitCostCentsPerUnit: Cents;
}

export interface SaleItemDto {
  id: string;
  productId: string;
  productName: string;
  baseUnit: BaseUnit;
  presentationId: string | null;
  presentationName: string | null;
  qtyMilli: Milli;
  unitPriceCents: Cents;
  lineTotalCents: Cents;
  batchesConsumed: SaleItemBatchDto[];
}

export interface PaymentDto {
  id: string;
  method: PaymentMethod;
  amountCents: Cents;
}

export interface SaleDto {
  id: string;
  terminalId: string;
  folio: number;
  workerId: string;
  workerName: string;
  customerId: string | null;
  customerName: string | null;
  priceList: PriceList;
  totalCents: Cents;
  status: 'completed' | 'voided';
  voidedReason: string | null;
  voidedAt: string | null;
  replacesSaleId: string | null;
  createdAt: string;
  items: SaleItemDto[];
  payments: PaymentDto[];
}

export interface OrderItemDto {
  id: string;
  productId: string;
  productName: string;
  baseUnit: BaseUnit;
  qtyMilli: Milli;
}

export interface OrderDto {
  id: string;
  customerId: string | null;
  customerName: string | null;
  dueAt: string;
  status: 'pending' | 'completed' | 'cancelled';
  note: string | null;
  items: OrderItemDto[];
}

export interface CashCutDto {
  id: string;
  terminalId: string;
  workerId: string;
  workerName: string;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt: string | null;
  openingCashCents: Cents;
  countedCashCents: Cents | null;
  expectedCashCents: Cents;
  expectedTransferCents: Cents;
  expectedCardCents: Cents;
  differenceCents: Cents | null;
}

export interface ProfitReportDto {
  totalRevenueCents: Cents;
  retailRevenueCents: Cents;
  wholesaleRevenueCents: Cents;
  costOfGoodsSoldCents: Cents;
  grossProfitCents: Cents;
  shrinkageCostCents: Cents;
  netAfterShrinkageCents: Cents;
  salesCount: number;
  voidedCount: number;
  salesByWorker: { workerId: string; workerName: string; salesCount: number; totalCents: Cents }[];
}

export interface CloudSyncStatusDto {
  configured: boolean;
  mode: 'supabase_live' | 'local_replica';
  supabaseUrl: string | null;
  maskedApiKey: string | null;
  lastSyncAt: string | null;
  lastSyncError: string | null;
}

export interface SyncResultDto {
  syncedCount: number;
  mode: 'supabase_live' | 'local_replica';
  /** Present when the cloud push failed; rows stay pending and are retried next time. */
  error?: string | undefined;
}

export interface CloudConnectionTestResultDto {
  ok: boolean;
  mode: 'supabase_live' | 'local_replica';
  latencyMs: number;
  message: string;
}

export interface ConfigureCloudSyncInput {
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  workerId: string;
  pin: string;
}

export interface HealthStatusDto {
  dbOk: boolean;
  terminalId: string;
  terminalName: string;
  pendingOutboxCount: number;
  syncedOutboxCount: number;
  deadOutboxCount: number;
  oldestPendingAt: string | null;
  lastBackupAt: string | null;
  printerStatus: 'ready' | 'simulated' | 'error';
  cloudSync?: CloudSyncStatusDto | undefined;
}

export interface AuditLogDto {
  id: string;
  action: string;
  entity: string | null;
  entityId: string | null;
  workerId: string | null;
  terminalId: string | null;
  pinUsed: boolean;
  detailJson: string | null;
  createdAt: string;
}

export interface CompleteSaleInput {
  cartId: string;
  payments: { method: PaymentMethod; amountCents: Cents }[];
  printReceipt?: boolean | undefined;
  replacesSaleId?: string | undefined;
}

export interface VoidSaleInput {
  saleId: string;
  reason: string;
  workerId: string;
  pin: string;
}

export interface ReceivePurchaseLineInput {
  productId: string;
  presentationId?: string | null | undefined;
  qtyMilli: Milli;
  costTotalCents: Cents;
  expiresAt?: string | null | undefined;
}

export interface ReceivePurchaseInput {
  supplierId?: string | null | undefined;
  lines: ReceivePurchaseLineInput[];
}

export interface AdjustInventoryInput {
  productId: string;
  qtyDeltaMilli: Milli;
  reason: AdjustmentReason;
  note?: string | undefined;
  workerId: string;
  pin?: string | undefined;
}

export interface UpsertProductInput {
  id?: string | undefined;
  name: string;
  barcode?: string | null | undefined;
  categoryId?: string | null | undefined;
  baseUnit: BaseUnit;
  retailPriceCents: Cents;
  wholesalePriceCents: Cents;
  minStockMilli: Milli;
  maxDaysInStock?: number | null | undefined;
  fastKey: boolean;
  presentations?: { id?: string | undefined; name: string; qtyMilli: Milli | null; barcode?: string | null | undefined }[] | undefined;
}

export interface BulkPriceUpdateInput {
  pin: string;
  workerId: string;
  updates: { productId: string; retailPriceCents: Cents; wholesalePriceCents: Cents }[];
}
