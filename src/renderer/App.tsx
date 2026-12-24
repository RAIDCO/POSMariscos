import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { PosBootstrapData } from '../application/ipc-contract';
import { resolveBarcodeScanRouting } from '../domain/hardware';
import { posClient } from './api';
import { HardwareProvider } from './components/hardware/HardwareContext';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import {
  INITIAL_NAVIGATION,
  type NavigationState,
  type Notify,
  toScreenContext,
} from './components/layout/navigation-types';
import { NavRail } from './components/layout/NavRail';
import { Button } from './components/ui/controls';
import { Logo } from './components/ui/Logo';
import { Toast, type ToastMessage } from './components/ui/Toast';
import { errorMessage } from './error-messages';
import { CashPage } from './features/cash/CashPage';
import { FiadoPage } from './features/fiado/FiadoPage';
import { type InventoryFocus, InventoryPage } from './features/inventory/InventoryPage';
import { OrdersPage } from './features/orders/OrdersPage';
import { findByBarcode } from './features/sales/barcode-lookup';
import { SalesPage } from './features/sales/SalesPage';
import type { ScanRequest } from './features/sales/useBarcodeSale';
import { SettingsPage } from './features/settings/SettingsPage';
import { finishSplash } from './splash';

export function App(): React.JSX.Element {
  const [data, setData] = useState<PosBootstrapData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nav, setNav] = useState<NavigationState>(INITIAL_NAVIGATION);
  const [activeCartId, setActiveCartId] = useState<string>('');
  const [salesScan, setSalesScan] = useState<ScanRequest | null>(null);
  const [inventoryFocus, setInventoryFocus] = useState<InventoryFocus | null>(null);
  const [orderScan, setOrderScan] = useState<{
    id: string;
    nonce: number;
  } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback<Notify>((msg, kind = 'success', action) => {
    setToast({ msg, kind, id: Date.now(), action });
  }, []);
  const closeToast = useCallback(() => setToast(null), []);

  const refresh = useCallback(async () => {
    try {
      const res = await posClient.bootstrap();
      setData(res);
      setLoadError(null);
      // Something went well since then: the last problem is not in the way anymore.
      setToast((prev) => (prev?.kind === 'error' ? null : prev));
      setActiveCartId((prev) =>
        prev && res.carts.some((c) => c.id === prev) ? prev : (res.carts[0]?.id ?? ''),
      );
    } catch (err) {
      setLoadError(errorMessage(err));
      notify(errorMessage(err), 'error');
    }
  }, [notify]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const opened = data !== null || loadError !== null;
  useEffect(() => {
    if (opened) finishSplash();
  }, [opened]);

  /** Moving around by hand forgets whatever a scan had pointed at. */
  const go = useCallback((patch: Partial<NavigationState>) => {
    setInventoryFocus(null);
    setOrderScan(null);
    setSalesScan(null);
    // What went wrong on the last screen does not matter on this one.
    setToast((prev) => (prev?.kind === 'error' ? null : prev));
    setNav((prev) => ({ ...prev, ...patch }));
  }, []);
  const goToInventory = useCallback(
    (inventory: NavigationState['inventory'], focus: Partial<InventoryFocus> = {}) => {
      setInventoryFocus({
        productId: '',
        openSheet: false,
        barcode: '',
        fromSales: false,
        nonce: Date.now(),
        ...focus,
      });
      setSalesScan(null);
      setNav((prev) => ({ ...prev, tab: 'inventory', inventory }));
    },
    [],
  );

  const screenContext = useMemo(() => toScreenContext(nav), [nav]);
  const activeCart = data?.carts.find((c) => c.id === activeCartId) ?? data?.carts[0];

  /** Says whether the code meant something on this screen, which decides the sound. */
  const handleScan = useCallback(
    (code: string): boolean => {
      if (!data) return false;
      const decision = resolveBarcodeScanRouting(code, screenContext);
      if (decision.action === 'IGNORE') {
        notify(decision.reason, 'error');
        return false;
      }
      const { barcode } = decision;
      const match = findByBarcode(data.products, barcode);

      switch (decision.action) {
        case 'ADD_TO_ACTIVE_CART':
          setSalesScan({ barcode, nonce: Date.now() });
          return match !== null;
        case 'TEST_SCANNER':
          return true;
        case 'FILL_NEW_PRODUCT_BARCODE':
          goToInventory('product', { barcode });
          return true;
        case 'ADD_TO_NEW_ORDER':
          if (match) setOrderScan({ id: match.product.id, nonce: Date.now() });
          else notify(`El código ${barcode} no está registrado.`, 'error');
          return match !== null;
        default:
          if (!match) {
            goToInventory('product', { barcode });
            notify('Ese código es nuevo. Registra el producto.');
            return true;
          }
          goToInventory(nav.inventory, {
            productId: match.product.id,
            openSheet: decision.action === 'OPEN_PRODUCT',
          });
          return true;
      }
    },
    [data, screenContext, nav.inventory, notify, goToInventory],
  );

  const openHardwarePage = useCallback(() => go({ tab: 'settings' }), [go]);

  if (!data) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-hielo text-ink">
        <Logo className="h-20 w-20" />
        <p className="text-base font-bold">
          {loadError ? 'No se pudo abrir la base de datos' : 'Abriendo…'}
        </p>
        {loadError && (
          <>
            <p className="max-w-md text-center text-sm text-ink-muted">{loadError}</p>
            <Button variant="primary" onClick={() => void refresh()}>
              Reintentar
            </Button>
          </>
        )}
      </div>
    );
  }

  const createWorker = async (name: string) => {
    try {
      await posClient.createWorker(name);
      await refresh();
      notify(`${name} ya puede vender`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };
  const shared = { onRefresh: refresh, onNotify: notify };
  const cloud = data.health.cloudSync;

  return (
    <HardwareProvider
      screenContext={screenContext}
      onBarcodeScanned={handleScan}
      printerStatus={data.health.printerStatus}
      onOpenHardwarePage={openHardwarePage}
    >
      <div className="flex h-screen flex-col overflow-hidden bg-hielo text-ink md:flex-row">
        <NavRail
          active={nav.tab}
          onSelect={(tab) => go({ tab })}
          pendingOrders={data.orders.filter((o) => o.status === 'pending').length}
          cloudConfigured={Boolean(cloud?.configured)}
          cloudError={Boolean(cloud?.lastSyncError)}
          pendingUploads={data.health.pendingOutboxCount}
          onOpenCloud={() => go({ tab: 'settings' })}
        />

        <main key={nav.tab} className="screen-enter min-h-0 min-w-0 flex-1 overflow-hidden">
          <ErrorBoundary resetKey={nav.tab} onContinue={refresh}>
            {nav.tab === 'sales' && (
              <SalesPage
                carts={data.carts}
                activeCartId={activeCart?.id ?? ''}
                onSelectCart={setActiveCartId}
                onCreateWorker={createWorker}
                products={data.products}
                categories={data.categories}
                customers={data.customers}
                printerStatus={data.health.printerStatus}
                scanRequest={salesScan}
                cashOpen={data.activeCashCut !== null}
                onOpenCash={() => go({ tab: 'cash', cash: 'cut' })}
                onRestock={(productId) => goToInventory('purchase', { productId, fromSales: true })}
                onCorrectStock={(productId) =>
                  goToInventory('adjust', { productId, fromSales: true })
                }
                onNewProduct={() => goToInventory('product')}
                {...shared}
              />
            )}
            {nav.tab === 'inventory' && (
              <InventoryPage
                subTab={nav.inventory}
                onSelectSubTab={(inventory) => go({ inventory })}
                focus={inventoryFocus}
                onBackToSales={() => go({ tab: 'sales' })}
                products={data.products}
                categories={data.categories}
                suppliers={data.suppliers}
                fridges={data.fridges}
                movements={data.stockMovements}
                workers={data.workers}
                {...shared}
              />
            )}
            {nav.tab === 'fiado' && (
              <FiadoPage
                subTab={nav.fiado}
                onSelectSubTab={(fiado) => go({ fiado })}
                customers={data.customers}
                workers={data.workers}
                {...shared}
              />
            )}
            {nav.tab === 'orders' && (
              <OrdersPage
                subTab={nav.orders}
                onSelectSubTab={(orders) => go({ orders })}
                orders={data.orders}
                customers={data.customers}
                products={data.products}
                activeCart={activeCart}
                scannedProduct={orderScan}
                onSwitchToSales={() => go({ tab: 'sales' })}
                {...shared}
              />
            )}
            {nav.tab === 'cash' && (
              <CashPage
                subTab={nav.cash}
                onSelectSubTab={(cash) => go({ cash })}
                activeCashCut={data.activeCashCut}
                cashCuts={data.cashCuts}
                sales={data.sales}
                workers={data.workers}
                activeCart={activeCart}
                openAccounts={data.carts.filter((c) => c.items.length > 0).map((c) => c.workerName)}
                onSwitchToSales={() => go({ tab: 'sales' })}
                {...shared}
              />
            )}
            {nav.tab === 'settings' && (
              <SettingsPage
                products={data.products}
                workers={data.workers}
                demoData={data.demoData}
                health={data.health}
                auditLogs={data.auditLogs}
                onRegisterBarcode={(barcode) => goToInventory('product', { barcode })}
                {...shared}
              />
            )}
          </ErrorBoundary>
        </main>

        <Toast toast={toast} onClose={closeToast} />
      </div>
    </HardwareProvider>
  );
}
