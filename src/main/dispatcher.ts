import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { z } from 'zod';
import type { PrinterConfigDto } from '../application/hardware-types';
import type { PosBootstrapData } from '../application/ipc-contract';
import type { ClockPort, IdGenPort, PinPort } from '../application/ports';
import { PosService } from '../application/pos-service';
import { configureConnectionAndMigrate } from '../infrastructure/db/migrations';
import { seedMariscosDatabaseIfEmpty } from '../infrastructure/db/seed';
import { SqlitePosRepository } from '../infrastructure/db/sqlite-repository';
import { EscPosReceiptPrinter } from '../infrastructure/hardware/printer';
import { SqlitePinManager } from '../infrastructure/security/pin-manager';
import {
  adjustInventorySchema,
  bulkUpdatePricesSchema,
  completeSaleSchema,
  configureCloudSyncSchema,
  configurePrinterSchema,
  createOrderSchema,
  nonFiadoMethodSchema,
  priceListSchema,
  receivePurchaseSchema,
  upsertCustomerSchema,
  upsertProductSchema,
  voidAndReloadSchema,
  voidSaleSchema,
} from './rpc-schemas';

export interface PosRuntime {
  db: Database.Database;
  service: PosService;
  pinManager: PinPort;
  printer: EscPosReceiptPrinter;
}

function loadSavedPrinterConfig(db: Database.Database): PrinterConfigDto | null {
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('printer_config') as
      | { value: string }
      | undefined;
    if (!row) return null;
    return configurePrinterSchema.parse(JSON.parse(row.value));
  } catch {
    return null;
  }
}

function savePrinterConfig(db: Database.Database, config: PrinterConfigDto): void {
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES ('printer_config', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(JSON.stringify(config), nowIso);
}

export function createPosRuntime(dbPath: string, backupDir?: string | undefined): PosRuntime {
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

  configureConnectionAndMigrate(db, clock.nowIso());
  const repo = new SqlitePosRepository(db, idGen, backupDir);
  const pinManager = new SqlitePinManager(db, clock, '1234');
  const printer = new EscPosReceiptPrinter(false);
  const savedPrinter = loadSavedPrinterConfig(db);
  if (savedPrinter) printer.configure(savedPrinter);

  const service = new PosService(repo, pinManager, printer, clock);
  seedMariscosDatabaseIfEmpty(db, repo, clock.nowMs());
  return { db, service, pinManager, printer };
}

export function buildBootstrapData(service: PosService): PosBootstrapData {
  return {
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

export async function dispatchPosMethod(
  runtime: PosRuntime,
  method: string,
  rawArgs: unknown[],
): Promise<unknown> {
  const { service, pinManager, db } = runtime;

  switch (method) {
    case 'bootstrap':
      return buildBootstrapData(service);
    case 'createWorker': {
      const [name] = z.tuple([z.string().min(1).max(60)]).parse(rawArgs);
      return service.createWorker(name);
    }
    case 'setCartPriceList': {
      const [cartId, priceList] = z.tuple([z.string().min(1), priceListSchema]).parse(rawArgs);
      return service.setCartPriceList(cartId, priceList);
    }
    case 'setCartCustomer': {
      const [cartId, customerId] = z.tuple([z.string().min(1), z.string().min(1).nullable()]).parse(rawArgs);
      return service.setCartCustomer(cartId, customerId);
    }
    case 'upsertCartItem': {
      const [cartId, productId, presentationId, qtyMilli] = z
        .tuple([z.string().min(1), z.string().min(1), z.string().min(1).nullable(), z.number().int().positive()])
        .parse(rawArgs);
      return service.upsertCartItem(cartId, productId, presentationId, qtyMilli);
    }
    case 'setCartItemPriceOverride': {
      const [cartItemId, unitPriceOverrideCents, workerId, pin] = z
        .tuple([z.string().min(1), z.number().int().nonnegative().nullable(), z.string().min(1), z.string().min(1)])
        .parse(rawArgs);
      return service.setCartItemPriceOverride(cartItemId, unitPriceOverrideCents, workerId, pin);
    }
    case 'removeCartItem': {
      const [cartItemId] = z.tuple([z.string().min(1)]).parse(rawArgs);
      return service.removeCartItem(cartItemId);
    }
    case 'clearCart': {
      const [cartId] = z.tuple([z.string().min(1)]).parse(rawArgs);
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
      const [name, phone] = z.tuple([z.string().min(1), z.string().nullable()]).parse(rawArgs);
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
      const [customerId] = z.tuple([z.string().min(1)]).parse(rawArgs);
      return service.getCustomerLedger(customerId);
    }
    case 'recordFiadoPayment': {
      const [customerId, amountCents, method] = z
        .tuple([z.string().min(1), z.number().int().positive(), nonFiadoMethodSchema])
        .parse(rawArgs);
      return service.recordFiadoPayment(customerId, amountCents, method);
    }
    case 'adjustFiadoBalance': {
      const [customerId, deltaCents, reason, workerId, pin] = z
        .tuple([z.string().min(1), z.number().int(), z.string().min(1), z.string().min(1), z.string().min(1)])
        .parse(rawArgs);
      return service.adjustFiadoBalance(customerId, deltaCents, reason, workerId, pin);
    }
    case 'createOrder': {
      const [input] = z.tuple([createOrderSchema]).parse(rawArgs);
      return service.createOrder(input);
    }
    case 'updateOrderStatus': {
      const [orderId, status] = z
        .tuple([z.string().min(1), z.enum(['pending', 'completed', 'cancelled'])])
        .parse(rawArgs);
      return service.updateOrderStatus(orderId, status);
    }
    case 'loadOrderIntoCart': {
      const [orderId, cartId] = z.tuple([z.string().min(1), z.string().min(1)]).parse(rawArgs);
      return service.loadOrderIntoCart(orderId, cartId);
    }
    case 'openCashCut': {
      const [workerId, openingCashCents] = z.tuple([z.string().min(1), z.number().int().nonnegative()]).parse(rawArgs);
      return service.openCashCut(workerId, openingCashCents);
    }
    case 'closeCashCut': {
      const [cashCutId, countedCashCents] = z.tuple([z.string().min(1), z.number().int().nonnegative()]).parse(rawArgs);
      return service.closeCashCut(cashCutId, countedCashCents);
    }
    case 'getProfitReport': {
      const [pin, workerId] = z.tuple([z.string().min(1), z.string().min(1)]).parse(rawArgs);
      return service.getProfitReport(pin, workerId);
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
    case 'changeManagerPin': {
      const [currentPin, newPin] = z.tuple([z.string().min(1), z.string().regex(/^\d{4,8}$/)]).parse(rawArgs);
      return pinManager.changePin(currentPin, newPin);
    }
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
      const [saleId] = z.tuple([z.string().min(1)]).parse(rawArgs);
      return service.reprintSaleTicket(saleId);
    }
    case 'printCashCutTicket': {
      const [cashCutId] = z.tuple([z.string().min(1)]).parse(rawArgs);
      return service.printCashCutTicket(cashCutId);
    }
    default:
      throw new Error(`Unknown POS RPC method: ${method}`);
  }
}

export function resolveDefaultDbPaths(baseDir: string): { dbPath: string; backupDir: string } {
  const dataDir = path.join(baseDir, 'pos-data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return {
    dbPath: path.join(dataDir, 'mariscos-pos.db'),
    backupDir: path.join(dataDir, 'backups'),
  };
}
