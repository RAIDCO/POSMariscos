import type { SerialPortInfoDto } from '../application/hardware-types';
import type { PosApi } from '../application/ipc-contract';

declare global {
  interface Window {
    posApi?: PosApi;
  }
}

async function rpcCall<T>(method: string, ...args: unknown[]): Promise<T> {
  if (typeof window !== 'undefined' && window.posApi) {
    const fn = window.posApi[method as keyof PosApi] as (...fnArgs: unknown[]) => Promise<T>;
    return fn(...args);
  }

  const res = await fetch('/api/pos-rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method, args }),
  });

  const payload = (await res.json()) as { ok: boolean; data?: T; error?: string };
  if (!payload.ok) {
    throw new Error(payload.error ?? `RPC ${method} failed`);
  }
  return payload.data as T;
}

export const posClient: PosApi = {
  bootstrap: () => rpcCall('bootstrap'),
  createWorker: (name) => rpcCall('createWorker', name),
  setCartPriceList: (cartId, priceList) => rpcCall('setCartPriceList', cartId, priceList),
  setCartCustomer: (cartId, customerId) => rpcCall('setCartCustomer', cartId, customerId),
  upsertCartItem: (cartId, productId, presentationId, qtyMilli) =>
    rpcCall('upsertCartItem', cartId, productId, presentationId, qtyMilli),
  setCartItemPriceOverride: (cartItemId, unitPriceOverrideCents, workerId, pin) =>
    rpcCall('setCartItemPriceOverride', cartItemId, unitPriceOverrideCents, workerId, pin),
  removeCartItem: (cartItemId) => rpcCall('removeCartItem', cartItemId),
  clearCart: (cartId) => rpcCall('clearCart', cartId),
  completeSale: (input) => rpcCall('completeSale', input),
  voidSale: (input) => rpcCall('voidSale', input),
  voidAndReloadSaleToCart: (input) => rpcCall('voidAndReloadSaleToCart', input),
  createCategory: (name) => rpcCall('createCategory', name),
  upsertProduct: (input) => rpcCall('upsertProduct', input),
  bulkUpdatePrices: (input) => rpcCall('bulkUpdatePrices', input),
  createSupplier: (name, phone) => rpcCall('createSupplier', name, phone),
  receivePurchase: (input) => rpcCall('receivePurchase', input),
  adjustInventory: (input) => rpcCall('adjustInventory', input),
  upsertCustomer: (input) => rpcCall('upsertCustomer', input),
  getCustomerLedger: (customerId) => rpcCall('getCustomerLedger', customerId),
  recordFiadoPayment: (customerId, amountCents, method) =>
    rpcCall('recordFiadoPayment', customerId, amountCents, method),
  adjustFiadoBalance: (customerId, deltaCents, reason, workerId, pin) =>
    rpcCall('adjustFiadoBalance', customerId, deltaCents, reason, workerId, pin),
  createOrder: (input) => rpcCall('createOrder', input),
  updateOrderStatus: (orderId, status) => rpcCall('updateOrderStatus', orderId, status),
  loadOrderIntoCart: (orderId, cartId) => rpcCall('loadOrderIntoCart', orderId, cartId),
  openCashCut: (workerId, openingCashCents) => rpcCall('openCashCut', workerId, openingCashCents),
  closeCashCut: (cashCutId, countedCashCents) => rpcCall('closeCashCut', cashCutId, countedCashCents),
  getProfitReport: (pin, workerId) => rpcCall('getProfitReport', pin, workerId),
  createBackup: () => rpcCall('createBackup'),
  syncPendingOutbox: () => rpcCall('syncPendingOutbox'),
  configureCloudSync: (input) => rpcCall('configureCloudSync', input),
  testCloudConnection: () => rpcCall('testCloudConnection'),
  changeManagerPin: (currentPin, newPin) => rpcCall('changeManagerPin', currentPin, newPin),
  listPrinters: () => rpcCall('listPrinters'),
  getPrinterConfig: () => rpcCall('getPrinterConfig'),
  configurePrinter: (config) => rpcCall('configurePrinter', config),
  printTestTicket: () => rpcCall('printTestTicket'),
  reprintSaleTicket: (saleId) => rpcCall('reprintSaleTicket', saleId),
  printCashCutTicket: (cashCutId) => rpcCall('printCashCutTicket', cashCutId),
  chooseSerialPort: async (portId: string) => {
    if (typeof window !== 'undefined' && window.posApi?.chooseSerialPort) {
      await window.posApi.chooseSerialPort(portId);
    }
  },
  onSerialPortPicker: (cb: (ports: SerialPortInfoDto[]) => void) => {
    if (typeof window !== 'undefined' && window.posApi?.onSerialPortPicker) {
      return window.posApi.onSerialPortPicker(cb);
    }
    return () => {};
  },
};
