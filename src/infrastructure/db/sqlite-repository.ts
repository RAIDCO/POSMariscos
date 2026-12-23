import type Database from 'better-sqlite3';
import type { IdGenPort, PosRepositoryPort, RemovedCartLine } from '../../application/ports';
import type { DateRangeInput } from '../../application/store-types';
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
  WorkerDto,
} from '../../application/types';
import type { Cents, Milli } from '../../domain/money';
import type { PaymentMethod, PriceList } from '../../domain/pricing';
import type { SecretCipher } from '../sync/cloud-credentials';
import * as cartRepo from './repos/cart-repo';
import * as cashRepo from './repos/cash-repo';
import * as catalogRepo from './repos/catalog-repo';
import * as cloudSyncRepo from './repos/cloud-sync-repo';
import * as fiadoOrdersRepo from './repos/fiado-orders-repo';
import * as inventoryRepo from './repos/inventory-repo';
import * as outboxHelper from './repos/outbox-audit-helper';
import { getProfitReport } from './repos/profit-repo';
import { voidSaleIntoCart } from './repos/redo-sale-repo';
import * as salesRepo from './repos/sales-repo';

export class SqlitePosRepository implements PosRepositoryPort {
  readonly ctx: outboxHelper.DbContext;

  constructor(
    db: Database.Database,
    idGen: IdGenPort,
    backupDir?: string | undefined,
    cipher?: SecretCipher | undefined,
  ) {
    const existingTerminal = db
      .prepare('SELECT id, name FROM terminals LIMIT 1')
      .get() as { id: string; name: string } | undefined;

    let terminalId = 'term-caja-1';
    let terminalName = 'Caja Principal - Mariscos';
    if (existingTerminal) {
      terminalId = existingTerminal.id;
      terminalName = existingTerminal.name;
    } else {
      db.prepare('INSERT INTO terminals (id, name) VALUES (?, ?)').run(terminalId, terminalName);
    }

    this.ctx = { db, idGen, terminalId, terminalName, backupDir, cipher };
  }

  getTerminalInfo(): { id: string; name: string } {
    return { id: this.ctx.terminalId, name: this.ctx.terminalName };
  }

  listWorkers(): WorkerDto[] {
    return catalogRepo.listWorkers(this.ctx);
  }
  createWorker(name: string): WorkerDto {
    return catalogRepo.createWorker(this.ctx, name);
  }
  listCategories(): CategoryDto[] {
    return catalogRepo.listCategories(this.ctx);
  }
  createCategory(name: string): CategoryDto {
    return catalogRepo.createCategory(this.ctx, name);
  }
  listProducts(): ProductDto[] {
    return catalogRepo.listProducts(this.ctx);
  }
  upsertProduct(input: UpsertProductInput, nowIso: string): ProductDto {
    return catalogRepo.upsertProduct(this.ctx, input, nowIso);
  }
  bulkUpdatePrices(updates: BulkPriceUpdateInput['updates'], workerId: string, nowIso: string): void {
    catalogRepo.bulkUpdatePrices(this.ctx, updates, workerId, nowIso);
  }

  listSuppliers(): SupplierDto[] {
    return inventoryRepo.listSuppliers(this.ctx);
  }
  createSupplier(name: string, phone: string | null, nowIso: string): SupplierDto {
    return inventoryRepo.createSupplier(this.ctx, name, phone, nowIso);
  }
  listActiveBatches(): BatchDto[] {
    return inventoryRepo.listActiveBatches(this.ctx);
  }
  receivePurchase(input: ReceivePurchaseInput, nowIso: string): { purchaseId: string; batchIds: string[] } {
    return inventoryRepo.receivePurchase(this.ctx, input, nowIso);
  }
  adjustInventory(input: AdjustInventoryInput, pinUsed: boolean, nowIso: string): void {
    inventoryRepo.adjustInventory(this.ctx, input, pinUsed, nowIso);
  }

  listCarts(): CartDto[] {
    return cartRepo.listCarts(this.ctx);
  }
  setCartPriceList(cartId: string, priceList: PriceList, nowIso: string): CartDto {
    return cartRepo.setCartPriceList(this.ctx, cartId, priceList, nowIso);
  }
  setCartCustomer(cartId: string, customerId: string | null, nowIso: string): CartDto {
    return cartRepo.setCartCustomer(this.ctx, cartId, customerId, nowIso);
  }
  upsertCartItem(
    cartId: string,
    productId: string,
    presentationId: string | null,
    qtyMilli: Milli,
    nowIso: string,
  ): CartDto {
    return cartRepo.upsertCartItem(this.ctx, cartId, productId, presentationId, qtyMilli, nowIso);
  }
  setCartItemPriceOverride(
    cartItemId: string,
    unitPriceOverrideCents: Cents | null,
    workerId: string,
    nowIso: string,
  ): CartDto {
    return cartRepo.setCartItemPriceOverride(
      this.ctx,
      cartItemId,
      unitPriceOverrideCents,
      workerId,
      nowIso,
    );
  }
  removeCartItem(cartItemId: string, nowIso: string): CartDto {
    return cartRepo.removeCartItem(this.ctx, cartItemId, nowIso);
  }
  getCartLine(cartItemId: string): RemovedCartLine | null {
    return cartRepo.getCartLine(this.ctx, cartItemId);
  }
  restoreCartLine(line: RemovedCartLine, nowIso: string): CartDto {
    return cartRepo.restoreCartLine(this.ctx, line, nowIso);
  }
  clearCart(cartId: string, nowIso: string): CartDto {
    return cartRepo.clearCart(this.ctx, cartId, nowIso);
  }

  completeSaleTransaction(input: CompleteSaleInput, nowIso: string): SaleDto {
    return salesRepo.completeSaleTransaction(this.ctx, input, nowIso);
  }
  voidSaleTransaction(saleId: string, reason: string, workerId: string, nowIso: string): SaleDto {
    return salesRepo.voidSaleTransaction(this.ctx, saleId, reason, workerId, nowIso);
  }
  voidSaleIntoCart(
    input: { saleId: string; reason: string; workerId: string; targetCartId: string },
    nowIso: string,
  ): { voidedSale: SaleDto; cart: CartDto } {
    return voidSaleIntoCart(this.ctx, input, nowIso);
  }
  listSales(limit?: number): SaleDto[] {
    return salesRepo.listSales(this.ctx, limit);
  }
  listSalesInRange(fromIso: string, toIso: string): SaleDto[] {
    return salesRepo.listSalesInRange(this.ctx, fromIso, toIso);
  }
  getSaleById(saleId: string): SaleDto | null {
    return salesRepo.getSaleById(this.ctx, saleId);
  }

  listCustomers(): CustomerDto[] {
    return fiadoOrdersRepo.listCustomers(this.ctx);
  }
  upsertCustomer(
    input: { id?: string | undefined; name: string; phone?: string | null | undefined; alwaysWholesale: boolean },
    nowIso: string,
  ): CustomerDto {
    return fiadoOrdersRepo.upsertCustomer(this.ctx, input, nowIso);
  }
  getCustomerLedger(customerId: string): FiadoLedgerEntryDto[] {
    return fiadoOrdersRepo.getCustomerLedger(this.ctx, customerId);
  }
  recordFiadoPayment(
    customerId: string,
    amountCents: Cents,
    method: Exclude<PaymentMethod, 'fiado'>,
    nowIso: string,
  ): CustomerDto {
    return fiadoOrdersRepo.recordFiadoPayment(this.ctx, customerId, amountCents, method, nowIso);
  }
  adjustFiadoBalance(
    customerId: string,
    deltaCents: Cents,
    reason: string,
    workerId: string,
    nowIso: string,
  ): CustomerDto {
    return fiadoOrdersRepo.adjustFiadoBalance(this.ctx, customerId, deltaCents, reason, workerId, nowIso);
  }

  listOrders(): OrderDto[] {
    return fiadoOrdersRepo.listOrders(this.ctx);
  }
  createOrder(
    input: { customerId: string | null; dueAt: string; note: string | null; items: { productId: string; qtyMilli: Milli }[] },
    nowIso: string,
  ): OrderDto {
    return fiadoOrdersRepo.createOrder(this.ctx, input, nowIso);
  }
  updateOrderStatus(orderId: string, status: 'pending' | 'completed' | 'cancelled', nowIso: string): OrderDto {
    return fiadoOrdersRepo.updateOrderStatus(this.ctx, orderId, status, nowIso);
  }
  loadOrderIntoCart(orderId: string, cartId: string, nowIso: string): CartDto {
    return fiadoOrdersRepo.loadOrderIntoCart(this.ctx, orderId, cartId, nowIso);
  }

  getActiveCashCut(): CashCutDto | null {
    return cashRepo.getActiveCashCut(this.ctx);
  }
  listCashCuts(): CashCutDto[] {
    return cashRepo.listCashCuts(this.ctx);
  }
  openCashCut(workerId: string, openingCashCents: Cents, nowIso: string): CashCutDto {
    return cashRepo.openCashCut(this.ctx, workerId, openingCashCents, nowIso);
  }
  closeCashCut(cashCutId: string, countedCashCents: Cents, nowIso: string): CashCutDto {
    return cashRepo.closeCashCut(this.ctx, cashCutId, countedCashCents, nowIso);
  }

  addCashMovement(
    input: { direction: 'in' | 'out'; amountCents: Cents; concept: string; workerId: string },
    nowIso: string,
  ): CashCutDto {
    return cashRepo.addCashMovement(this.ctx, input, nowIso);
  }

  getProfitReport(range?: DateRangeInput): ProfitReportDto {
    return getProfitReport(this.ctx, range);
  }
  listAuditLogs(limit?: number): AuditLogDto[] {
    return outboxHelper.listAuditLogs(this.ctx, limit);
  }
  recordAudit(entry: {
    action: string;
    entity: string | null;
    entityId: string | null;
    workerId: string | null;
    pinUsed: boolean;
    detail: Record<string, unknown>;
    nowIso: string;
  }): void {
    outboxHelper.recordAudit(this.ctx, entry);
  }
  getHealthStatus(printerStatus: 'ready' | 'simulated' | 'error'): HealthStatusDto {
    return outboxHelper.getHealthStatus(this.ctx, printerStatus);
  }
  createBackup(nowIso: string): { backupPath: string; createdAt: string } {
    return outboxHelper.createBackup(this.ctx, nowIso);
  }
  syncPendingOutbox(nowIso: string): Promise<SyncResultDto> {
    return cloudSyncRepo.syncPendingOutboxWithCloud(this.ctx, nowIso);
  }
  configureCloudSync(input: Omit<ConfigureCloudSyncInput, 'pin'>, nowIso: string): Promise<CloudSyncStatusDto> {
    return cloudSyncRepo.configureCloudSync(this.ctx, input, nowIso);
  }
  testCloudConnection(): Promise<CloudConnectionTestResultDto> {
    return cloudSyncRepo.testCloudConnection(this.ctx);
  }
}
