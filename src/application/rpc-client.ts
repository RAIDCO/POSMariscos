import type { PosApi } from './ipc-contract';

/** Everything that is a plain request and answer. The serial port picker needs live events. */
export type PosRequests = Omit<PosApi, 'chooseSerialPort' | 'onSerialPortPicker'>;

/**
 * The one list of requests the screens can make. The type below refuses to compile if a method of
 * PosApi is missing here, so adding one means: contract, this list and its handler in src/main.
 */
const METHODS: Record<keyof PosRequests, true> = {
  bootstrap: true,
  createWorker: true,
  renameWorker: true,
  archiveWorker: true,
  setCartPriceList: true,
  setCartCustomer: true,
  upsertCartItem: true,
  setCartItemPriceOverride: true,
  removeCartItem: true,
  undoRemoveCartItem: true,
  clearCart: true,
  completeSale: true,
  voidSale: true,
  voidAndReloadSaleToCart: true,
  listSalesInRange: true,
  createCategory: true,
  upsertProduct: true,
  bulkUpdatePrices: true,
  archiveProduct: true,
  getProductPhotos: true,
  prepareProduct: true,
  saveFridge: true,
  archiveFridge: true,
  setProductFridge: true,
  createSupplier: true,
  receivePurchase: true,
  adjustInventory: true,
  upsertCustomer: true,
  getCustomerLedger: true,
  recordFiadoPayment: true,
  adjustFiadoBalance: true,
  createOrder: true,
  updateOrderStatus: true,
  loadOrderIntoCart: true,
  openCashCut: true,
  closeCashCut: true,
  addCashMovement: true,
  getProfitReport: true,
  createBackup: true,
  syncPendingOutbox: true,
  configureCloudSync: true,
  testCloudConnection: true,
  changeManagerPin: true,
  saveBusinessProfile: true,
  clearDemoData: true,
  listPrinters: true,
  getPrinterConfig: true,
  configurePrinter: true,
  printTestTicket: true,
  reprintSaleTicket: true,
  printCashCutTicket: true,
  openCashDrawer: true,
};

export const RPC_METHODS = Object.keys(METHODS) as (keyof PosRequests)[];

export function createPosRequests(
  send: (method: string, args: unknown[]) => Promise<unknown>,
): PosRequests {
  return Object.fromEntries(
    RPC_METHODS.map((method) => [method, (...args: unknown[]) => send(method, args)]),
  ) as unknown as PosRequests;
}
