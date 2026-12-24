import type { BaseUnit } from '../domain/format';
import type { Cents, Milli } from '../domain/money';
import type { PaymentMethod, PriceList } from '../domain/pricing';
import type { CloudSyncStatusDto } from './cloud-types';

export * from './cloud-types';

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
  fastKey: boolean;
  active: boolean;
  /** Which fridge it lives in; null when nobody said. */
  fridgeId: string | null;
  fridgeName: string | null;
  /** Chosen drawing; null leaves the picture blank. */
  icon: string | null;
  /** When its photo was taken, or null without one. The photo is asked for apart. */
  photoAt: string | null;
  stockMilli: Milli;
  isLowStockAlert: boolean;
  /** When stock last came in; null while nobody has said how much there is. */
  lastEntryAt: string | null;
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
  initialQtyMilli: Milli;
  remainingQtyMilli: Milli;
  costTotalCents: Cents;
  costPerUnitCents: Cents;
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
  /** What was taken, when the entry comes from a sale. */
  items: { productName: string; qtyMilli: Milli; baseUnit: BaseUnit }[];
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

export interface CashMovementDto {
  id: string;
  direction: 'in' | 'out';
  amountCents: Cents;
  concept: string;
  workerName: string | null;
  createdAt: string;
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
  /** Money put into / taken out of the drawer by hand (ice, a supplier, change). */
  cashInCents: Cents;
  cashOutCents: Cents;
  movements: CashMovementDto[];
  differenceCents: Cents | null;
}

export interface ProfitReportDto {
  totalRevenueCents: Cents;
  retailRevenueCents: Cents;
  wholesaleRevenueCents: Cents;
  costOfGoodsSoldCents: Cents;
  /** Sold without anybody having written down its cost. */
  revenueWithoutCostCents: Cents;
  grossProfitCents: Cents;
  shrinkageCostCents: Cents;
  netAfterShrinkageCents: Cents;
  salesCount: number;
  voidedCount: number;
  salesByWorker: { workerId: string; workerName: string; salesCount: number; totalCents: Cents }[];
}

export interface HealthStatusDto {
  dbOk: boolean;
  terminalId: string;
  terminalName: string;
  pendingOutboxCount: number;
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
  fastKey: boolean;
  /** Omitted keeps the current fridge / picture; null clears it. */
  fridgeId?: string | null | undefined;
  icon?: string | null | undefined;
  /** A small picture as a data URL. */
  photo?: string | null | undefined;
  /** Only needed when the price of an existing product changes. */
  workerId?: string | undefined;
  pin?: string | undefined;
  presentations?:
    | {
        id?: string | undefined;
        name: string;
        qtyMilli: Milli | null;
        barcode?: string | null | undefined;
      }[]
    | undefined;
}

export interface BulkPriceUpdateInput {
  pin: string;
  workerId: string;
  updates: { productId: string; retailPriceCents: Cents; wholesalePriceCents: Cents }[];
}

/** What a product still needs before its first sale. Each one can be said only once this way. */
export interface PrepareProductInput {
  productId: string;
  workerId: string;
  /** For retail and wholesale alike. */
  priceCents?: Cents | undefined;
  stockMilli?: Milli | undefined;
}
