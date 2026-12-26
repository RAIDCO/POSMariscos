import React, { useCallback, useEffect, useState } from 'react';
import type { PosBootstrapData } from '../application/ipc-contract';
import { resolveBarcodeScanRouting, type Screen } from '../domain/hardware';
import { posClient } from './api';
import { HardwareProvider } from './components/hardware/HardwareContext';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import type { Notify } from './components/layout/navigation-types';
import { NavRail } from './components/layout/NavRail';
import { Button } from './components/ui/controls';
import { Logo } from './components/ui/Logo';
import { Modal } from './components/ui/Modal';
import { Toast, type ToastMessage } from './components/ui/Toast';
import { errorMessage } from './error-messages';
import { CashPage } from './features/cash/CashPage';
import { OpenCashForm } from './features/cash/OpenCashForm';
import { FiadoPage } from './features/fiado/FiadoPage';
import { HistoryPage } from './features/history/HistoryPage';
import { OwnerDoor } from './features/owner/OwnerDoor';
import { ProductsPage, type ProductsRequest } from './features/products/ProductsPage';
import { type StockMode, StockModal } from './features/products/StockModal';
import { findByBarcode } from './features/sales/barcode-lookup';
import { SalesPage } from './features/sales/SalesPage';
import type { ScanRequest } from './features/sales/useBarcodeSale';
import { SettingsPage } from './features/settings/SettingsPage';
import { finishSplash } from './splash';
import { useOwnerTimeout } from './useOwnerTimeout';

/** What can be open on top of Vender without leaving it. */
type Sheet =
  | { kind: 'door'; next: (() => void) | null }
  /** `once`: the passcode was typed only for this, so the door closes again afterwards. */
  | { kind: 'stock'; productId: string; mode: StockMode; once: boolean }
  | { kind: 'cash' };

export function App(): React.JSX.Element {
  const [data, setData] = useState<PosBootstrapData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>('sales');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [activeCartId, setActiveCartId] = useState<string>('');
  const [salesScan, setSalesScan] = useState<ScanRequest | null>(null);
  const [productsRequest, setProductsRequest] = useState<ProductsRequest | null>(null);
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
  const go = useCallback((next: Screen) => {
    setProductsRequest(null);
    setSalesScan(null);
    setSheet(null);
    // What went wrong on the last screen does not matter on this one.
    setToast((prev) => (prev?.kind === 'error' ? null : prev));
    setScreen(next);
  }, []);
  const registerProduct = useCallback(
    (barcode: string) => {
      go('products');
      setProductsRequest({ barcode, nonce: Date.now() });
    },
    [go],
  );

  const inside = data?.owner.inside ?? false;
  const leaveOwner = useCallback(async () => {
    go('sales');
    await posClient.leaveOwner().catch(() => undefined);
    await refresh();
  }, [go, refresh]);
  useOwnerTimeout(inside, () => void leaveOwner());

  /** Goes on at once when the owner is inside; otherwise asks for the passcode first. */
  const asOwner = (next: () => void) => (inside ? next() : setSheet({ kind: 'door', next }));
  const fixStock = (productId: string, mode: StockMode) =>
    asOwner(() => setSheet({ kind: 'stock', productId, mode, once: !inside }));

  /** Says whether the code meant something on this screen, which decides the sound. */
  const handleScan = useCallback(
    (code: string): boolean => {
      if (!data) return false;
      if (sheet) {
        notify('Termina lo que tienes abierto y vuelve a pasar el producto.', 'error');
        return false;
      }
      const decision = resolveBarcodeScanRouting(code, screen);
      if (decision.action === 'IGNORE') {
        notify(decision.reason, 'error');
        return false;
      }
      const request = { barcode: decision.barcode, nonce: Date.now() };
      if (decision.action === 'ADD_TO_ACTIVE_CART') {
        setSalesScan(request);
        return findByBarcode(data.products, decision.barcode) !== null;
      }
      if (decision.action === 'FIND_PRODUCT') setProductsRequest(request);
      return true;
    },
    [data, screen, sheet, notify],
  );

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
  const { products, categories, customers, workers, health } = data;
  const activeCart = data.carts.find((c) => c.id === activeCartId) ?? data.carts[0];
  const workerId = activeCart?.workerId ?? workers[0]?.id ?? '';
  const closeSheet = () => setSheet(null);
  const stockProduct = sheet?.kind === 'stock' && products.find((p) => p.id === sheet.productId);

  return (
    <HardwareProvider
      screen={screen}
      onBarcodeScanned={handleScan}
      printerStatus={health.printerStatus}
      onNotify={notify}
    >
      <div className="flex h-screen flex-col overflow-hidden bg-hielo text-ink md:flex-row">
        <NavRail
          active={screen}
          ownerInside={inside && !(sheet?.kind === 'stock' && sheet.once)}
          settingsAlert={Boolean(health.cloudSync?.lastSyncError)}
          onSelect={go}
          onEnter={() => setSheet({ kind: 'door', next: null })}
          onLeave={() => void leaveOwner()}
        />

        <main key={screen} className="screen-enter min-h-0 min-w-0 flex-1 overflow-hidden">
          <ErrorBoundary resetKey={screen} onContinue={refresh}>
            {screen === 'sales' && (
              <SalesPage
                carts={data.carts}
                activeCartId={activeCart?.id ?? ''}
                onSelectCart={setActiveCartId}
                onCreateWorker={createWorker}
                products={products}
                categories={categories}
                customers={customers}
                printerStatus={health.printerStatus}
                scanRequest={salesScan}
                ownerInside={inside}
                covered={sheet !== null}
                cashOpen={data.activeCashCut !== null}
                onOpenCash={() => setSheet({ kind: 'cash' })}
                onRestock={(productId) => fixStock(productId, 'add')}
                onCorrectStock={(productId) => fixStock(productId, 'count')}
                onNewProduct={() => asOwner(() => registerProduct(''))}
                {...shared}
              />
            )}
            {screen === 'products' && (
              <ProductsPage
                request={productsRequest}
                products={products}
                categories={categories}
                workers={workers}
                {...shared}
              />
            )}
            {screen === 'history' && <HistoryPage workers={workers} {...shared} />}
            {screen === 'cash' && (
              <CashPage
                cut={data.activeCashCut}
                history={data.cashCuts.filter((c) => c.status === 'closed')}
                workers={workers}
                openAccounts={data.carts.filter((c) => c.items.length > 0).map((c) => c.workerName)}
                {...shared}
              />
            )}
            {screen === 'fiado' && (
              <FiadoPage customers={customers} workers={workers} {...shared} />
            )}
            {screen === 'settings' && (
              <SettingsPage
                products={products}
                workers={workers}
                owner={data.owner}
                demoData={data.demoData}
                health={health}
                onRegisterBarcode={registerProduct}
                {...shared}
              />
            )}
          </ErrorBoundary>
        </main>

        {sheet?.kind === 'door' && (
          <OwnerDoor
            onEntered={async () => {
              await refresh();
              closeSheet();
              sheet.next?.();
            }}
            onClose={closeSheet}
          />
        )}
        {sheet?.kind === 'cash' && (
          <Modal title="Abrir caja" onClose={closeSheet}>
            <OpenCashForm
              workerId={workerId}
              onOpened={async () => {
                await refresh();
                closeSheet();
              }}
              onNotify={notify}
            />
          </Modal>
        )}
        {sheet?.kind === 'stock' && stockProduct && (
          <StockModal
            product={stockProduct}
            mode={sheet.mode}
            workerId={workerId}
            onClose={() => (sheet.once ? void leaveOwner() : closeSheet())}
            {...shared}
          />
        )}
        <Toast toast={toast} onClose={closeToast} />
      </div>
    </HardwareProvider>
  );
}
