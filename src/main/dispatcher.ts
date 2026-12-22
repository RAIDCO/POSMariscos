import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { z } from 'zod';
import type { PosBootstrapData } from '../application/ipc-contract';
import { PinGuard } from '../application/pin-guard';
import type { ClockPort, IdGenPort, PinPort } from '../application/ports';
import { PosService } from '../application/pos-service';
import { StoreService } from '../application/store-service';
import { configureConnectionAndMigrate } from '../infrastructure/db/migrations';
import { compactOutbox } from '../infrastructure/db/repos/cloud-sync-repo';
import { seedMariscosDatabaseIfEmpty } from '../infrastructure/db/seed';
import { SqlitePosRepository } from '../infrastructure/db/sqlite-repository';
import { SqliteStoreRepository } from '../infrastructure/db/sqlite-store-repository';
import { EscPosReceiptPrinter } from '../infrastructure/hardware/printer';
import { SqlitePinManager } from '../infrastructure/security/pin-manager';
import type { SecretCipher } from '../infrastructure/sync/cloud-credentials';
import {
  adjustInventorySchema,
  bulkUpdatePricesSchema,
  completeSaleSchema,
  configureCloudSyncSchema,
  configurePrinterSchema,
  createOrderSchema,
  dateRangeSchema,
  nonFiadoMethodSchema,
  priceListSchema,
  receivePurchaseSchema,
  upsertCustomerSchema,
  upsertProductSchema,
  voidAndReloadSchema,
  voidSaleSchema,
} from './rpc-schemas';
import { loadSavedPrinterConfig, savePrinterConfig } from './printer-settings';
import { storeRpcMethods } from './rpc-store-methods';

export interface PosRuntime {
  db: Database.Database;
  service: PosService;
  store: StoreService;
  pinManager: PinPort;
  printer: EscPosReceiptPrinter;
}

export function createPosRuntime(
  dbPath: string,
  backupDir?: string | undefined,
  cipher?: SecretCipher | undefined,
): PosRuntime {
  if (backupDir && !fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const abi = process.versions.modules;
  const abiBindingPath = path.resolve(
    process.cwd(),
    `node_modules/better-sqlite3/build/Release/better_sqlite3_abi${abi}.node`,
  );
  const db = fs.existsSync(abiBindingPath)
    ? new Database(dbPath, { nativeBinding: abiBindingPath })
    : new Database(dbPath);
  const clock: ClockPort = { nowIso: () => new Date().toISOString(), nowMs: () => Date.now() };
  const idGen: IdGenPort = { nextId: () => randomUUID() };

  configureConnectionAndMigrate(db, clock.nowIso(), backupDir);
  const repo = new SqlitePosRepository(db, idGen, backupDir, cipher);
  const storeRepo = new SqliteStoreRepository(repo.ctx);
  const pinManager = new SqlitePinManager(db, clock, '1234');
  const printer = new EscPosReceiptPrinter(false);
  const savedPrinter = loadSavedPrinterConfig(db);
  if (savedPrinter) printer.configure(savedPrinter);

  const service = new PosService(repo, pinManager, printer, clock);
  seedMariscosDatabaseIfEmpty(db, repo, clock.nowMs());
  compactOutbox(repo.ctx);
  const store = new StoreService(
    storeRepo,
    repo,
    new PinGuard(repo, pinManager, clock),
    pinManager,
    printer,
    clock,
  );
  return { db, service, store, pinManager, printer };
}

export function buildBootstrapData({ service, store }: PosRuntime): PosBootstrapData {
  return {
    fridges: store.listFridges(),
    stockMovements: store.listStockMovements(300),
    business: store.getBusinessProfile(),
    demoData: store.getDemoDataStatus(),
    workers: service.listWorkers(),
    categories: service.listCategories(),
    products: service.listProducts(),
    suppliers: service.listSuppliers(),
    batches: service.listActiveBatches(),
    carts: service.listCarts(),
    customers: service.listCustomers(),
    orders: service.listOrders(),
    sales: service.listSales(50),
    activeCashCut: service.getActiveCashCut(),
    cashCuts: service.listCashCuts(),
    health: service.getHealthStatus(),
    auditLogs: service.listAuditLogs(40),
  };
}

const id = z.string().min(1);

export async function dispatchPosMethod(
  runtime: PosRuntime,
  method: string,
  rawArgs: unknown[],
): Promise<unknown> {
  const { service, db } = runtime;

  const storeMethod = Object.hasOwn(storeRpcMethods, method) ? storeRpcMethods[method] : undefined;
  if (storeMethod) return storeMethod(runtime, rawArgs);

  switch (method) {
    case 'bootstrap':
      return buildBootstrapData(runtime);
    case 'createWorker': {
      const [name] = z.tuple([z.string().min(1).max(60)]).parse(rawArgs);
      return service.createWorker(name);
    }
    case 'setCartPriceList': {
      const [cartId, priceList] = z.tuple([id, priceListSchema]).parse(rawArgs);
      return service.setCartPriceList(cartId, priceList);
    }
    case 'setCartCustomer': {
      const [cartId, customerId] = z.tuple([id, id.nullable()]).parse(rawArgs);
      return service.setCartCustomer(cartId, customerId);
    }
    case 'upsertCartItem': {
      const [cartId, productId, presentationId, qtyMilli] = z
        .tuple([id, id, id.nullable(), z.number().int().positive()])
        .parse(rawArgs);
      return service.upsertCartItem(cartId, productId, presentationId, qtyMilli);
    }
    case 'setCartItemPriceOverride': {
      const [cartItemId, unitPriceOverrideCents, workerId, pin] = z
        .tuple([id, z.number().int().nonnegative().nullable(), id, id])
        .parse(rawArgs);
      return service.setCartItemPriceOverride(cartItemId, unitPriceOverrideCents, workerId, pin);
    }
    case 'removeCartItem': {
      const [cartItemId] = z.tuple([id]).parse(rawArgs);
      return service.removeCartItem(cartItemId);
    }
    case 'undoRemoveCartItem': {
      const [cartItemId] = z.tuple([id]).parse(rawArgs);
      return service.undoRemoveCartItem(cartItemId);
    }
    case 'clearCart': {
      const [cartId] = z.tuple([id]).parse(rawArgs);
      return service.clearCart(cartId);
    }
    case 'completeSale': {
      const [input] = z.tuple([completeSaleSchema]).parse(rawArgs);
      return service.completeSale(input);
    }
    case 'voidSale': {
      const [input] = z.tuple([voidSaleSchema]).parse(rawArgs);
      return service.voidSale(input);
    }
    case 'voidAndReloadSaleToCart': {
      const [input] = z.tuple([voidAndReloadSchema]).parse(rawArgs);
      return service.voidAndReloadSaleToCart(input);
    }
    case 'createCategory': {
      const [name] = z.tuple([z.string().min(1).max(80)]).parse(rawArgs);
      return service.createCategory(name);
    }
    case 'upsertProduct': {
      const [input] = z.tuple([upsertProductSchema]).parse(rawArgs);
      return service.upsertProduct(input);
    }
    case 'bulkUpdatePrices': {
      const [input] = z.tuple([bulkUpdatePricesSchema]).parse(rawArgs);
      return service.bulkUpdatePrices(input);
    }
    case 'createSupplier': {
      const [name, phone] = z.tuple([id, z.string().nullable()]).parse(rawArgs);
      return service.createSupplier(name, phone);
    }
    case 'receivePurchase': {
      const [input] = z.tuple([receivePurchaseSchema]).parse(rawArgs);
      return service.receivePurchase(input);
    }
    case 'adjustInventory': {
      const [input] = z.tuple([adjustInventorySchema]).parse(rawArgs);
      service.adjustInventory(input);
      return null;
    }
    case 'upsertCustomer': {
      const [input] = z.tuple([upsertCustomerSchema]).parse(rawArgs);
      return service.upsertCustomer(input);
    }
    case 'getCustomerLedger': {
      const [customerId] = z.tuple([id]).parse(rawArgs);
      return service.getCustomerLedger(customerId);
    }
    case 'recordFiadoPayment': {
      const [customerId, amountCents, method] = z
        .tuple([id, z.number().int().positive(), nonFiadoMethodSchema])
        .parse(rawArgs);
      return service.recordFiadoPayment(customerId, amountCents, method);
    }
    case 'adjustFiadoBalance': {
      const [customerId, deltaCents, reason, workerId, pin] = z
        .tuple([id, z.number().int(), id, id, id])
        .parse(rawArgs);
      return service.adjustFiadoBalance(customerId, deltaCents, reason, workerId, pin);
    }
    case 'createOrder': {
      const [input] = z.tuple([createOrderSchema]).parse(rawArgs);
      return service.createOrder(input);
    }
    case 'updateOrderStatus': {
      const [orderId, status] = z
        .tuple([id, z.enum(['pending', 'completed', 'cancelled'])])
        .parse(rawArgs);
      return service.updateOrderStatus(orderId, status);
    }
    case 'loadOrderIntoCart': {
      const [orderId, cartId] = z.tuple([id, id]).parse(rawArgs);
      return service.loadOrderIntoCart(orderId, cartId);
    }
    case 'openCashCut': {
      const [workerId, openingCashCents] = z
        .tuple([id, z.number().int().nonnegative()])
        .parse(rawArgs);
      return service.openCashCut(workerId, openingCashCents);
    }
    case 'closeCashCut': {
      const [cashCutId, countedCashCents] = z
        .tuple([id, z.number().int().nonnegative()])
        .parse(rawArgs);
      return service.closeCashCut(cashCutId, countedCashCents);
    }
    case 'getProfitReport': {
      const [pin, workerId, range] = z.tuple([id, id, dateRangeSchema]).parse(rawArgs);
      return service.getProfitReport(pin, workerId, range);
    }
    case 'createBackup':
      return service.createBackup();
    case 'syncPendingOutbox':
      return service.syncPendingOutbox();
    case 'configureCloudSync': {
      const [input] = z.tuple([configureCloudSyncSchema]).parse(rawArgs);
      return service.configureCloudSync(input);
    }
    case 'testCloudConnection':
      return service.testCloudConnection();
    case 'listPrinters':
      return service.listPrinters();
    case 'getPrinterConfig':
      return service.getPrinterConfig();
    case 'configurePrinter': {
      const [cfg] = z.tuple([configurePrinterSchema]).parse(rawArgs);
      const saved = service.configurePrinter(cfg);
      savePrinterConfig(db, saved);
      return saved;
    }
    case 'printTestTicket':
      return service.printTestTicket();
    case 'reprintSaleTicket': {
      const [saleId] = z.tuple([id]).parse(rawArgs);
      return service.reprintSaleTicket(saleId);
    }
    case 'printCashCutTicket': {
      const [cashCutId] = z.tuple([id]).parse(rawArgs);
      return service.printCashCutTicket(cashCutId);
    }
    default:
      throw new Error(`Unknown POS RPC method: ${method}`);
  }
}

export function resolveDefaultDbPaths(baseDir: string): { dbPath: string; backupDir: string } {
  // POS_DATA_DIR lets tests and demos run on a throwaway folder instead of the real store data.
  const dataDir = process.env['POS_DATA_DIR'] ?? path.join(baseDir, 'pos-data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return {
    dbPath: path.join(dataDir, 'mariscos-pos.db'),
    backupDir: path.join(dataDir, 'backups'),
  };
}
