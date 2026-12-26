import type { PosApi } from './ipc-contract';

/** Everything that is a plain request and answer. The serial port picker needs live events. */
export type PosRequests = Omit<PosApi, 'chooseSerialPort' | 'onSerialPortPicker'>;

/**
 * The one list of requests the screens can make, and who may make them. Selling is for anyone;
 * the main process refuses the rest until the owner types the passcode. The type refuses to
 * compile if a method of PosApi is missing here, so adding one means: contract, this list and its
 * handler in src/main.
 */
export const METHOD_ACCESS: Record<keyof PosRequests, 'anyone' | 'owner'> = {
  bootstrap: 'anyone',
  enterAsOwner: 'anyone',
  leaveOwner: 'anyone',

  createWorker: 'anyone',
  setCartPriceList: 'anyone',
  setCartCustomer: 'anyone',
  upsertCartItem: 'anyone',
  setCartItemPriceOverride: 'anyone', // with the passcode, or with the owner inside
  removeCartItem: 'anyone',
  undoRemoveCartItem: 'anyone',
  clearCart: 'anyone',
  completeSale: 'anyone',
  openCashCut: 'anyone',
  getProductPhotos: 'anyone',
  prepareProduct: 'anyone',

  createCategory: 'owner',
  upsertProduct: 'owner',
  archiveProduct: 'owner',
  receivePurchase: 'owner',
  adjustInventory: 'owner',

  listSalesInRange: 'owner',
  getProfitReport: 'owner',
  voidSale: 'owner',
  reprintSaleTicket: 'owner',

  closeCashCut: 'owner',
  addCashMovement: 'owner',

  upsertCustomer: 'owner',
  getCustomerLedger: 'owner',
  recordFiadoPayment: 'owner',
  adjustFiadoBalance: 'owner',

  renameWorker: 'owner',
  archiveWorker: 'owner',
  changeManagerPin: 'owner',
  clearDemoData: 'owner',
  syncPendingOutbox: 'owner',
  configureCloudSync: 'owner',
  testCloudConnection: 'owner',
  listPrinters: 'owner',
  getPrinterConfig: 'owner',
  configurePrinter: 'owner',
  printTestTicket: 'owner',
  openCashDrawer: 'owner',
};

const RPC_METHODS = Object.keys(METHOD_ACCESS) as (keyof PosRequests)[];

export function createPosRequests(
  send: (method: string, args: unknown[]) => Promise<unknown>,
): PosRequests {
  return Object.fromEntries(
    RPC_METHODS.map((method) => [method, (...args: unknown[]) => send(method, args)]),
  ) as unknown as PosRequests;
}
