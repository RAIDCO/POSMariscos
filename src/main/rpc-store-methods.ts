import { z } from 'zod';
import type { PinGuard } from '../application/pin-guard';
import type { PosService } from '../application/pos-service';
import type { StoreService } from '../application/store-service';
import { cashMovementSchema, prepareProductSchema } from './rpc-schemas';

const id = z.string().min(1);
const workerName = z.string().trim().min(1).max(60);

type Handler = (
  services: { service: PosService; store: StoreService; guard: PinGuard },
  args: unknown[],
) => unknown;

/** Requests about the owner and arranging the store. Sales, stock and money: dispatcher.ts. */
export const storeRpcMethods: Record<string, Handler> = {
  enterAsOwner: ({ guard }, args) => {
    const [pin] = z.tuple([id]).parse(args);
    guard.enter(pin);
    return null;
  },
  leaveOwner: ({ guard }) => {
    guard.leave();
    return null;
  },
  archiveProduct: ({ store }, args) => {
    const [productId, workerId] = z.tuple([id, id]).parse(args);
    store.archiveProduct(productId, workerId);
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
  clearDemoData: ({ store }, args) => {
    const [workerId] = z.tuple([id]).parse(args);
    return store.clearDemoData(workerId);
  },
  changeManagerPin: ({ guard }, args) => {
    const [currentPin, newPin] = z.tuple([id, z.string().regex(/^\d{4,8}$/)]).parse(args);
    return guard.changePin(currentPin, newPin);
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
