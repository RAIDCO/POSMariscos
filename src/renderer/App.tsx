import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { PosBootstrapData } from '../application/ipc-contract';
import { type ActivePosScreenContext, resolveBarcodeScanRouting } from '../domain/hardware';
import { posClient } from './api';
import { HardwareProvider } from './components/hardware/HardwareContext';
import { HardwareStatusModal } from './components/hardware/HardwareStatusModal';
import { ContextualHeader } from './components/layout/ContextualHeader';
import type {
  FiadoSubTab, InventorySubTab, MainTab, ManagementSubTab, OrdersSubTab,
} from './components/layout/navigation-types';
import { SidebarNav } from './components/layout/SidebarNav';
import { TileMark } from './components/ui/TileMark';
import { errorMessage } from './error-messages';
import { FiadoPage } from './features/fiado/FiadoPage';
import { InventoryPage } from './features/inventory/InventoryPage';
import { ManagementPage } from './features/management/ManagementPage';
import { OrdersPage } from './features/orders/OrdersPage';
import { findByBarcode } from './features/sales/barcode-lookup';
import { SalesPage, type ScanRequest } from './features/sales/SalesPage';

export function App(): React.JSX.Element {
  const [data, setData] = useState<PosBootstrapData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('sales');
  const [activeCartId, setActiveCartId] = useState<string>('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(() => {
    try { return localStorage.getItem('pos_sidebar_expanded') === 'true'; } catch { return false; }
  });
  const toggleSidebarExpanded = useCallback(() => {
    setSidebarExpanded((prev) => {
      const next = !prev;
      try { localStorage.setItem('pos_sidebar_expanded', String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const [inventorySubTab, setInventorySubTab] = useState<InventorySubTab>('alerts');
  const [fiadoSubTab, setFiadoSubTab] = useState<FiadoSubTab>('accounts');
  const [ordersSubTab, setOrdersSubTab] = useState<OrdersSubTab>('list');
  const [managementSubTab, setManagementSubTab] = useState<ManagementSubTab>('cash_cut');

  const [scannedInventoryProductId, setScannedInventoryProductId] = useState<string>('');
  const [scannedNewBarcode, setScannedNewBarcode] = useState<string>('');
  const [salesScan, setSalesScan] = useState<ScanRequest | null>(null);

  const [toast, setToast] = useState<{ msg: string; kind: 'success' | 'error'; id: number } | null>(
    null,
  );

  const notify = useCallback((msg: string, kind: 'success' | 'error' = 'success') => {
    setToast({ msg, kind, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.kind === 'error' ? 6500 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const refresh = useCallback(async () => {
    try {
      const res = await posClient.bootstrap();
      setData(res);
      setLoadError(null);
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

  const screenContext = useMemo<ActivePosScreenContext>(() => {
    if (activeTab === 'sales') return { tab: 'sales' };
    if (activeTab === 'inventory') return { tab: 'inventory', subTab: inventorySubTab };
    if (activeTab === 'fiado') return { tab: 'fiado', subTab: fiadoSubTab };
    if (activeTab === 'orders') return { tab: 'orders', subTab: ordersSubTab };
    return { tab: 'management', subTab: managementSubTab };
  }, [activeTab, inventorySubTab, fiadoSubTab, ordersSubTab, managementSubTab]);

  const activeCart = data?.carts.find((c) => c.id === activeCartId) ?? data?.carts[0];

  const handleGlobalBarcodeScan = useCallback(
    (barcode: string) => {
      if (!data) return;
      const decision = resolveBarcodeScanRouting(barcode, screenContext);

      if (decision.action === 'ADD_TO_ACTIVE_CART') {
        setSalesScan({ barcode: decision.barcode, nonce: Date.now() });
        return;
      }

      if (
        decision.action === 'SELECT_PURCHASE_PRODUCT' ||
        decision.action === 'SELECT_ADJUST_PRODUCT' ||
        decision.action === 'FILTER_CATALOG_BY_BARCODE'
      ) {
        const match = findByBarcode(data.products, barcode);
        if (!match) {
          setScannedNewBarcode(barcode);
          setInventorySubTab('new_product');
          notify(`El código ${barcode} no está registrado. Da de alta el producto.`);
          return;
        }
        setScannedInventoryProductId(match.product.id);
        notify(`Seleccionado: ${match.product.name}`);
        return;
      }

      if (decision.action === 'FILL_NEW_PRODUCT_BARCODE') {
        setScannedNewBarcode(barcode);
        notify(`Código capturado: ${barcode}`);
        return;
      }

      if (decision.action === 'ADD_TO_NEW_ORDER') {
        notify('En pedidos, elige el producto de la lista. El lector funciona en Vender.', 'error');
        return;
      }

      notify(decision.reason, 'error');
    },
    [data, screenContext, notify],
  );

  if (!data) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-hielo text-ink">
        <TileMark className={`h-14 w-14 text-cobalt ${loadError ? '' : 'animate-pulse'}`} />
        <p className="text-base font-bold">
          {loadError ? 'No se pudo abrir la base de datos' : 'Abriendo el mostrador…'}
        </p>
        {loadError && (
          <>
            <p className="max-w-md text-center text-sm text-ink-muted">{loadError}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded-[10px] bg-cobalt px-4 py-2 text-sm font-bold text-white"
            >
              Reintentar
            </button>
          </>
        )}
      </div>
    );
  }

  const alertCount = data.products.filter((p) => p.isLowStockAlert || p.isAgingAlert).length;
  const pendingOrdersCount = data.orders.filter((o) => o.status === 'pending').length;
  const totalDebtCents = data.customers.reduce((sum, c) => sum + c.fiadoBalanceCents, 0);

  const handleCreateWorker = async (name: string) => {
    try {
      await posClient.createWorker(name);
      await refresh();
      notify(`Cuenta nueva para ${name}`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <HardwareProvider
      screenContext={screenContext}
      onBarcodeScanned={handleGlobalBarcodeScan}
      printerStatus={data.health.printerStatus}
    >
      <div className="flex h-screen overflow-hidden bg-hielo text-ink">
        <SidebarNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          isExpanded={sidebarExpanded}
          onToggleExpanded={toggleSidebarExpanded}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          alertCount={alertCount}
          pendingOrdersCount={pendingOrdersCount}
          pendingOutboxCount={data.health.pendingOutboxCount}
          cloudConfigured={Boolean(data.health.cloudSync?.configured)}
        />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <ContextualHeader
            activeTab={activeTab}
            onOpenMobileMenu={() => setMobileSidebarOpen(true)}
            activeCashCut={data.activeCashCut}
            onOpenCashCut={() => {
              setManagementSubTab('cash_cut');
              setActiveTab('management');
            }}
            inventorySubTab={inventorySubTab}
            onSelectInventorySubTab={setInventorySubTab}
            alertCount={alertCount}
            fiadoSubTab={fiadoSubTab}
            onSelectFiadoSubTab={setFiadoSubTab}
            totalDebtCents={totalDebtCents}
            ordersSubTab={ordersSubTab}
            onSelectOrdersSubTab={setOrdersSubTab}
            pendingOrdersCount={pendingOrdersCount}
            managementSubTab={managementSubTab}
            onSelectManagementSubTab={setManagementSubTab}
            salesCount={data.sales.length}
          />

          <main className="min-h-0 flex-1 overflow-hidden">
            {activeTab === 'sales' && (
              <SalesPage
                carts={data.carts}
                activeCartId={activeCart?.id ?? ''}
                onSelectCart={setActiveCartId}
                onCreateWorker={handleCreateWorker}
                products={data.products}
                categories={data.categories}
                customers={data.customers}
                printerStatus={data.health.printerStatus}
                scanRequest={salesScan}
                onRefresh={refresh}
                onNotify={notify}
              />
            )}

            {activeTab === 'inventory' && (
              <InventoryPage
                subTab={inventorySubTab}
                onSelectSubTab={setInventorySubTab}
                products={data.products}
                categories={data.categories}
                suppliers={data.suppliers}
                batches={data.batches}
                workers={data.workers}
                scannedProductId={scannedInventoryProductId}
                scannedNewBarcode={scannedNewBarcode}
                onRefresh={refresh}
                onNotify={notify}
              />
            )}

            {activeTab === 'fiado' && (
              <FiadoPage
                subTab={fiadoSubTab}
                onSelectSubTab={setFiadoSubTab}
                customers={data.customers}
                workers={data.workers}
                onRefresh={refresh}
                onNotify={notify}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersPage
                subTab={ordersSubTab}
                onSelectSubTab={setOrdersSubTab}
                orders={data.orders}
                customers={data.customers}
                products={data.products}
                activeCart={activeCart}
                onSwitchToSales={() => setActiveTab('sales')}
                onRefresh={refresh}
                onNotify={notify}
              />
            )}

            {activeTab === 'management' && (
              <ManagementPage
                subTab={managementSubTab}
                sales={data.sales}
                activeCashCut={data.activeCashCut}
                cashCuts={data.cashCuts}
                workers={data.workers}
                activeCart={activeCart}
                health={data.health}
                auditLogs={data.auditLogs}
                onSwitchToSales={() => setActiveTab('sales')}
                onRefresh={refresh}
                onNotify={notify}
              />
            )}
          </main>
        </div>

        <HardwareStatusModal products={data.products} onRefresh={refresh} onNotify={notify} />

        <div aria-live="polite" className="pointer-events-none fixed right-5 bottom-5 z-[60]">
          {toast && (
            <div
              key={toast.id}
              role={toast.kind === 'error' ? 'alert' : 'status'}
              className={`line-enter flex max-w-sm items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-bold shadow-[0_12px_32px_-8px_rgba(16,36,58,0.35)] ${
                toast.kind === 'error' ? 'bg-chile text-white' : 'bg-ink text-white'
              }`}
            >
              {toast.kind === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-limon-wash" />
              )}
              <span>{toast.msg}</span>
            </div>
          )}
        </div>
      </div>
    </HardwareProvider>
  );
}
