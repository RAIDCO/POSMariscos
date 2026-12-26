import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { z } from 'zod';
import type { PosBootstrapData } from '../application/ipc-contract';
import { FACTORY_PIN, PinGuard } from '../application/pin-guard';
import type { ClockPort, IdGenPort } from '../application/ports';
import { MAX_CENTS } from '../domain/money';
import { PosService } from '../application/pos-service';
import { METHOD_ACCESS } from '../application/rpc-client';
import { StoreService } from '../application/store-service';
import { configureConnectionAndMigrate } from '../infrastructure/db/migrations';
import { compactOutbox } from '../infrastructure/db/repos/cloud-sync-repo';
import { loadProductListOnce } from '../infrastructure/db/repos/product-list-repo';
import { seedMariscosDatabaseIfEmpty } from '../infrastructure/db/seed';
import { SqlitePosRepository } from '../infrastructure/db/sqlite-repository';
import { SqliteStoreRepository } from '../infrastructure/db/sqlite-store-repository';
import { EscPosReceiptPrinter } from '../infrastructure/hardware/printer';
import { SqlitePinManager } from '../infrastructure/security/pin-manager';
import type { SecretCipher } from '../infrastructure/sync/cloud-credentials';
import {
  adjustInventorySchema,
  completeSaleSchema,
  configureCloudSyncSchema,
  centsSchema,
  configurePrinterSchema,
  dateRangeSchema,
  nonFiadoMethodSchema,
  priceListSchema,
  qtySchema,
  receivePurchaseSchema,
  upsertCustomerSchema,
  upsertProductSchema,
  voidSaleSchema,
} from './rpc-schemas';
import { loadSavedPrinterConfig, savePrinterConfig } from './printer-settings';
import { storeRpcMethods } from './rpc-store-methods';

export interface PosRuntime {
  db: Database.Database;
  service: PosService;
  store: StoreService;
  guard: PinGuard;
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

  const db = new Database(dbPath);
  const clock: ClockPort = { nowIso: () => new Date().toISOString(), nowMs: () => Date.now() };
  const idGen: IdGenPort = { nextId: () => randomUUID() };

  configureConnectionAndMigrate(db, clock.nowIso(), backupDir);
  const repo = new SqlitePosRepository(db, idGen, backupDir, cipher);
  const storeRepo = new SqliteStoreRepository(repo.ctx);
  const guard = new PinGuard(repo, new SqlitePinManager(db, clock, FACTORY_PIN), clock);
  const printer = new EscPosReceiptPrinter(false);
  const savedPrinter = loadSavedPrinterConfig(db);
  if (savedPrinter) printer.configure(savedPrinter);

  const service = new PosService(repo, guard, printer, clock);
  seedMariscosDatabaseIfEmpty(db, repo, clock.nowMs());
  loadProductListOnce(repo.ctx, clock.nowIso());
  compactOutbox(repo.ctx);
  const store = new StoreService(storeRepo, repo, printer, clock);
  return { db, service, store, guard, printer };
}

export function buildBootstrapData({ service, store, guard }: PosRuntime): PosBootstrapData {
  return {
    owner: guard.owner,
    demoData: store.getDemoDataStatus(),
    workers: service.listWorkers(),
    categories: service.listCategories(),
    products: service.listProducts(),
    carts: service.listCarts(),
    customers: service.listCustomers(),
    activeCashCut: service.getActiveCashCut(),
    cashCuts: service.listCashCuts(),
    health: service.getHealthStatus(),
  };
}

const id = z.string().min(1);

export async function dispatchPosMethod(
  runtime: PosRuntime,
  method: string,
  rawArgs: unknown[],
): Promise<unknown> {
  const { service, db } = runtime;
  // A method nobody listed is refused too: forgetting it must not leave a door open.
  if (!Object.hasOwn(METHOD_ACCESS, method)) throw new Error(`Unknown POS RPC method: ${method}`);
  if (METHOD_ACCESS[method as keyof typeof METHOD_ACCESS] === 'owner') {
    runtime.guard.requireOwner({ action: method });
  }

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
        .tuple([id, id, id.nullable(), qtySchema])
        .parse(rawArgs);
      return service.upsertCartItem(cartId, productId, presentationId, qtyMilli);
    }
    case 'setCartItemPriceOverride': {
      const [cartItemId, unitPriceOverrideCents, workerId, pin] = z
        .tuple([id, centsSchema.nullable(), id, id.optional()])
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
    case 'createCategory': {
      const [name] = z.tuple([z.string().min(1).max(80)]).parse(rawArgs);
      return service.createCategory(name);
    }
    case 'upsertProduct': {
      const [input] = z.tuple([upsertProductSchema]).parse(rawArgs);
      return service.upsertProduct(input);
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
        .tuple([id, centsSchema.positive(), nonFiadoMethodSchema])
        .parse(rawArgs);
      return service.recordFiadoPayment(customerId, amountCents, method);
    }
    case 'adjustFiadoBalance': {
      const [customerId, deltaCents, reason, workerId] = z
        .tuple([id, z.number().int().min(-MAX_CENTS).max(MAX_CENTS), id, id])
        .parse(rawArgs);
      return service.adjustFiadoBalance(customerId, deltaCents, reason, workerId);
    }
    case 'openCashCut': {
      const [workerId, openingCashCents] = z.tuple([id, centsSchema]).parse(rawArgs);
      return service.openCashCut(workerId, openingCashCents);
    }
    case 'closeCashCut': {
      const [cashCutId, countedCashCents] = z.tuple([id, centsSchema]).parse(rawArgs);
      return service.closeCashCut(cashCutId, countedCashCents);
    }
    case 'getProfitReport': {
      const [range] = z.tuple([dateRangeSchema]).parse(rawArgs);
      return service.getProfitReport(range);
    }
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
