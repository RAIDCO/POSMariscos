import { contextBridge, ipcRenderer } from 'electron';
import type { SerialPortInfoDto } from '../application/hardware-types';
import type { PosApi } from '../application/ipc-contract';

function invoke<T>(method: string, ...args: unknown[]): Promise<T> {
  return ipcRenderer.invoke('pos:rpc', { method, args }) as Promise<T>;
}

const posApi: PosApi = {
  bootstrap: () => invoke('bootstrap'),
  createWorker: (name) => invoke('createWorker', name),
  setCartPriceList: (cartId, priceList) => invoke('setCartPriceList', cartId, priceList),
  setCartCustomer: (cartId, customerId) => invoke('setCartCustomer', cartId, customerId),
  upsertCartItem: (cartId, productId, presentationId, qtyMilli) =>
    invoke('upsertCartItem', cartId, productId, presentationId, qtyMilli),
  setCartItemPriceOverride: (cartItemId, unitPriceOverrideCents, workerId, pin) =>
    invoke('setCartItemPriceOverride', cartItemId, unitPriceOverrideCents, workerId, pin),
  removeCartItem: (cartItemId) => invoke('removeCartItem', cartItemId),
  clearCart: (cartId) => invoke('clearCart', cartId),
  completeSale: (input) => invoke('completeSale', input),
  voidSale: (input) => invoke('voidSale', input),
  voidAndReloadSaleToCart: (input) => invoke('voidAndReloadSaleToCart', input),
  createCategory: (name) => invoke('createCategory', name),
  upsertProduct: (input) => invoke('upsertProduct', input),
  bulkUpdatePrices: (input) => invoke('bulkUpdatePrices', input),
  createSupplier: (name, phone) => invoke('createSupplier', name, phone),
  receivePurchase: (input) => invoke('receivePurchase', input),
  adjustInventory: (input) => invoke('adjustInventory', input),
  upsertCustomer: (input) => invoke('upsertCustomer', input),
  getCustomerLedger: (customerId) => invoke('getCustomerLedger', customerId),
  recordFiadoPayment: (customerId, amountCents, method) =>
    invoke('recordFiadoPayment', customerId, amountCents, method),
  adjustFiadoBalance: (customerId, deltaCents, reason, workerId, pin) =>
    invoke('adjustFiadoBalance', customerId, deltaCents, reason, workerId, pin),
  createOrder: (input) => invoke('createOrder', input),
  updateOrderStatus: (orderId, status) => invoke('updateOrderStatus', orderId, status),
  loadOrderIntoCart: (orderId, cartId) => invoke('loadOrderIntoCart', orderId, cartId),
  openCashCut: (workerId, openingCashCents) => invoke('openCashCut', workerId, openingCashCents),
  closeCashCut: (cashCutId, countedCashCents) => invoke('closeCashCut', cashCutId, countedCashCents),
  getProfitReport: (pin, workerId) => invoke('getProfitReport', pin, workerId),
  createBackup: () => invoke('createBackup'),
  syncPendingOutbox: () => invoke('syncPendingOutbox'),
  configureCloudSync: (input) => invoke('configureCloudSync', input),
  testCloudConnection: () => invoke('testCloudConnection'),
  changeManagerPin: (currentPin, newPin) => invoke('changeManagerPin', currentPin, newPin),
  listPrinters: () => invoke('listPrinters'),
  getPrinterConfig: () => invoke('getPrinterConfig'),
  configurePrinter: (config) => invoke('configurePrinter', config),
  printTestTicket: () => invoke('printTestTicket'),
  reprintSaleTicket: (saleId) => invoke('reprintSaleTicket', saleId),
  printCashCutTicket: (cashCutId) => invoke('printCashCutTicket', cashCutId),
  chooseSerialPort: (portId: string) => ipcRenderer.invoke('pos:choose-serial-port', portId) as Promise<void>,
  onSerialPortPicker: (cb: (ports: SerialPortInfoDto[]) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, ports: SerialPortInfoDto[]) => cb(ports);
    ipcRenderer.on('pos:serial-ports', listener);
    return () => {
      ipcRenderer.removeListener('pos:serial-ports', listener);
    };
  },
};

contextBridge.exposeInMainWorld('posApi', posApi);
