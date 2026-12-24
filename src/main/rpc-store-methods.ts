import { z } from 'zod';
import type { PosService } from '../application/pos-service';
import type { StoreService } from '../application/store-service';
import {
  businessProfileSchema,
  cashMovementSchema,
  fridgeSchema,
  prepareProductSchema,
} from './rpc-schemas';

const id = z.string().min(1);
const workerName = z.string().trim().min(1).max(60);

type Handler = (services: { service: PosService; store: StoreService }, args: unknown[]) => unknown;

/** Requests about arranging the store. Sales, stock and money live in dispatcher.ts. */
export const storeRpcMethods: Record<string, Handler> = {
  saveFridge: ({ store }, args) => {
    const [input] = z.tuple([fridgeSchema]).parse(args);
    return store.saveFridge(input);
  },
  archiveFridge: ({ store }, args) => {
    const [fridgeId] = z.tuple([id]).parse(args);
    store.archiveFridge(fridgeId);
    return null;
  },
  setProductFridge: ({ store }, args) => {
    const [productId, fridgeId] = z.tuple([id, id.nullable()]).parse(args);
    store.setProductFridge(productId, fridgeId);
    return null;
  },
  archiveProduct: ({ store }, args) => {
    const [productId, workerId, pin] = z.tuple([id, id, id]).parse(args);
    store.archiveProduct(productId, workerId, pin);
    return null;
  },
  getProductPhotos: ({ store }, args) => {
    const [productIds] = z.tuple([z.array(id).max(1000)]).parse(args);
    return store.getProductPhotos(productIds);
  },
  prepareProduct: ({ store }, args) => {
    const [input] = z.tuple([prepareProductSchema]).parse(args);
    return store.prepareProduct(input);
  },
  renameWorker: ({ store }, args) => {
    const [workerId, name] = z.tuple([id, workerName]).parse(args);
    store.renameWorker(workerId, name);
    return null;
  },
  archiveWorker: ({ store }, args) => {
    const [workerId] = z.tuple([id]).parse(args);
    store.archiveWorker(workerId);
    return null;
  },
  saveBusinessProfile: ({ store }, args) => {
    const [profile] = z.tuple([businessProfileSchema]).parse(args);
    return store.saveBusinessProfile(profile);
  },
  clearDemoData: ({ store }, args) => {
    const [workerId, pin] = z.tuple([id, id]).parse(args);
    return store.clearDemoData(workerId, pin);
  },
  changeManagerPin: ({ store }, args) => {
    const [currentPin, newPin] = z.tuple([id, z.string().regex(/^\d{4,8}$/)]).parse(args);
    return store.changeManagerPin(currentPin, newPin);
  },
  openCashDrawer: ({ store }, args) => {
    const [workerId] = z.tuple([id]).parse(args);
    return store.openCashDrawer(workerId);
  },
  addCashMovement: ({ service }, args) => {
    const [input] = z.tuple([cashMovementSchema]).parse(args);
    return service.addCashMovement(input);
  },
  listSalesInRange: ({ service }, args) => {
    const [fromIso, toIso] = z.tuple([z.iso.datetime(), z.iso.datetime()]).parse(args);
    return service.listSalesInRange(fromIso, toIso);
  },
};
