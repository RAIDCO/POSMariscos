import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShoppingBasket } from 'lucide-react';
import { formatSaleTicketText } from '../../../application/ticket-format';
import type {
  CartDto, CartItemDto, CategoryDto, CustomerDto, PresentationDto, ProductDto, SaleDto,
} from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import type { PaymentLine, PriceList } from '../../../domain/pricing';
import { posClient } from '../../api';
import type { PrinterStatus } from '../../components/hardware/HardwareContext';
import { errorMessage } from '../../error-messages';
import { findByBarcode, resolveScanAction } from './barcode-lookup';
import { ProductCatalogGrid } from './ProductCatalogGrid';
import {
  CheckoutModal, PriceOverrideModal, SaleReceiptModal, WeightQuantityModal,
} from './SalesModals';
import { lineKey, WorkerCartPanel } from './WorkerCartPanel';

export interface ScanRequest {
  barcode: string;
  nonce: number;
}

interface SalesPageProps {
  carts: CartDto[];
  activeCartId: string;
  onSelectCart: (cartId: string) => void;
  onCreateWorker: (name: string) => Promise<void>;
  products: ProductDto[];
  categories: CategoryDto[];
  customers: CustomerDto[];
  printerStatus: PrinterStatus;
  scanRequest: ScanRequest | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

interface Receipt {
  sale: SaleDto;
  changeCents: number;
  printNote: string | null;
}

export function SalesPage({
  carts, activeCartId, onSelectCart, onCreateWorker, products, categories, customers,
  printerStatus, scanRequest, onRefresh, onNotify,
}: SalesPageProps): React.JSX.Element {
  const activeCart = carts.find((c) => c.id === activeCartId) ?? carts[0];
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('FAST');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mobileCartOpen, setMobileCartOpen] = useState<boolean>(false);
  const [weighTarget, setWeighTarget] = useState<{
    product: ProductDto; pres: PresentationDto | null; mode?: 'add' | 'replace'; initialQtyMilli?: number;
  } | null>(null);
  const [overrideItem, setOverrideItem] = useState<CartItemDto | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [flashToken, setFlashToken] = useState<string | null>(null);
  const flashCounter = useRef(0);

  const modalOpen = Boolean(weighTarget || overrideItem || checkoutOpen || receipt);

  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      try {
        await action();
        await onRefresh();
        return true;
      } catch (err) {
        onNotify(errorMessage(err), 'error');
        return false;
      }
    },
    [onRefresh, onNotify],
  );

  const setCartLineQty = useCallback(
    async (product: ProductDto, qtyMilli: number, presentationId: string | null, mode: 'add' | 'replace' = 'add'): Promise<boolean> => {
      if (!activeCart) return false;
      const existing = activeCart.items.find((i) => i.productId === product.id && i.presentationId === presentationId);
      const nextQty = mode === 'replace' ? qtyMilli : (existing?.qtyMilli ?? 0) + qtyMilli;
      const ok = await run(() => posClient.upsertCartItem(activeCart.id, product.id, presentationId, nextQty));
      if (ok) {
        flashCounter.current += 1;
        setFlashToken(`${lineKey(product.id, presentationId)}#${flashCounter.current}`);
      }
      return ok;
    },
    [activeCart, run],
  );

  const addToCart = useCallback(
    (product: ProductDto, addMilli: number, presentationId: string | null) =>
      setCartLineQty(product, addMilli, presentationId, 'add'),
    [setCartLineQty],
  );

  /** One path for every barcode: the global USB scanner and Enter in the search box. */
  const handleBarcode = useCallback(
    async (code: string): Promise<boolean> => {
      const match = findByBarcode(products, code);
      if (!match) {
        onNotify(`El código ${code} no está en el catálogo.`, 'error');
        return false;
      }
      const action = resolveScanAction(match);
      if (action.kind === 'weigh') {
        setWeighTarget({ product: match.product, pres: action.presentation });
        return true;
      }
      const ok = await addToCart(match.product, action.addMilli, action.presentationId);
      if (ok) onNotify(`Agregado a la cuenta de ${activeCart?.workerName ?? ''}: ${match.product.name}`);
      return ok;
    },
    [products, addToCart, onNotify, activeCart?.workerName],
  );

  const handledScan = useRef<number | null>(null);
  useEffect(() => {
    if (!scanRequest || handledScan.current === scanRequest.nonce) return;
    handledScan.current = scanRequest.nonce;
    void handleBarcode(scanRequest.barcode);
  }, [scanRequest, handleBarcode]);

  const openCheckout = useCallback(() => {
    if (!activeCart || activeCart.items.length === 0) return;
    setMobileCartOpen(false);
    setCheckoutOpen(true);
  }, [activeCart]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (modalOpen || !activeCart) return;
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        const next: PriceList = activeCart.priceList === 'retail' ? 'wholesale' : 'retail';
        void run(() => posClient.setCartPriceList(activeCart.id, next));
      } else if (e.key === 'F9') {
        e.preventDefault();
        openCheckout();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCart, modalOpen, run, openCheckout]);

  if (!activeCart) {
    return <div className="p-8 text-ink-muted">No hay cuentas abiertas.</div>;
  }

  const q = searchQuery.toLowerCase().trim();
  const filteredProducts = products.filter((p) => {
    if (q) return p.name.toLowerCase().includes(q) || (p.barcode ?? '').includes(q);
    if (selectedCategoryId === 'FAST') return p.fastKey;
    if (selectedCategoryId === 'ALL') return true;
    return p.categoryId === selectedCategoryId;
  });

  const handleSearchKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !q) return;
    e.preventDefault();
    if (/^\d{4,}$/.test(searchQuery.trim())) {
      if (await handleBarcode(searchQuery.trim())) setSearchQuery('');
    } else if (filteredProducts.length === 1 && filteredProducts[0]) {
      setWeighTarget({ product: filteredProducts[0], pres: null });
    }
  };

  const handleConfirmSale = async (payments: PaymentLine[], printTicket: boolean, changeCents: number) => {
    try {
      const { sale, printResult } = await posClient.completeSale({
        cartId: activeCart.id, payments, printReceipt: printTicket,
      });
      setCheckoutOpen(false);
      const printNote = !printTicket
        ? null
        : printResult.error
          ? `El ticket no se imprimió (${printResult.error}). La venta sí quedó guardada.`
          : printerStatus !== 'ready'
            ? 'No hay impresora conectada: el ticket no salió en papel.'
            : null;
      setReceipt({ sale, changeCents, printNote });
      await onRefresh();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden lg:flex-row">
      <ProductCatalogGrid
        products={filteredProducts}
        categories={categories}
        priceList={activeCart.priceList}
        selectedCategoryId={selectedCategoryId}
        onSelectCategory={setSelectedCategoryId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchKeyDown={(e) => void handleSearchKeyDown(e)}
        onQuickAdd={(prod, milli, presId) => void addToCart(prod, milli, presId)}
        searchInputRef={searchInputRef}
        onOpenCustomWeight={(product, pres) => setWeighTarget({ product, pres })}
      />

      <div className="border-t border-line bg-surface px-3 py-2.5 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="flex w-full items-center justify-between rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white"
        >
          <span className="flex items-center gap-2">
            <ShoppingBasket className="h-4 w-4" />
            Cuenta de {activeCart.workerName} ({activeCart.items.length})
          </span>
          <span className="numerals text-2xl">{formatMxn(activeCart.totalCents)}</span>
        </button>
      </div>

      <WorkerCartPanel
        carts={carts}
        cart={activeCart}
        customers={customers}
        flashToken={flashToken}
        mobileCartOpen={mobileCartOpen}
        onCloseMobileCart={() => setMobileCartOpen(false)}
        onSelectCart={onSelectCart}
        onCreateWorker={onCreateWorker}
        onTogglePriceList={(list) => void run(() => posClient.setCartPriceList(activeCart.id, list))}
        onSelectCustomer={(custId) =>
          void run(() => posClient.setCartCustomer(activeCart.id, custId === '' ? null : custId))
        }
        onEditLineQty={(item) => {
          const prod = products.find((p) => p.id === item.productId);
          if (!prod) return;
          const pres = prod.presentations.find((pr) => pr.id === item.presentationId) ?? null;
          setWeighTarget({ product: prod, pres, mode: 'replace', initialQtyMilli: item.qtyMilli });
        }}
        onEditLinePrice={setOverrideItem}
        onRemoveItem={(itemId) => void run(() => posClient.removeCartItem(itemId))}
        onClearCart={() => void run(() => posClient.clearCart(activeCart.id))}
        onOpenCheckout={openCheckout}
      />

      {weighTarget && (
        <WeightQuantityModal
          product={weighTarget.product}
          presentation={weighTarget.pres}
          priceList={activeCart.priceList}
          mode={weighTarget.mode}
          initialQtyMilli={weighTarget.initialQtyMilli}
          onConfirm={(milli, presentationId) => {
            const { product, mode } = weighTarget;
            setWeighTarget(null);
            void setCartLineQty(product, milli, presentationId, mode ?? 'add');
          }}
          onClose={() => setWeighTarget(null)}
        />
      )}

      {overrideItem && (
        <PriceOverrideModal
          item={overrideItem}
          onConfirm={(cents, pin) => {
            void (async () => {
              try {
                await posClient.setCartItemPriceOverride(overrideItem.id, cents, activeCart.workerId, pin);
                setOverrideItem(null);
                await onRefresh();
                onNotify('Precio especial aplicado. Quedó en la bitácora.');
              } catch (err) {
                onNotify(errorMessage(err), 'error');
              }
            })();
          }}
          onClose={() => setOverrideItem(null)}
        />
      )}

      {checkoutOpen && (
        <CheckoutModal
          cart={activeCart}
          printerStatus={printerStatus}
          onConfirm={handleConfirmSale}
          onClose={() => setCheckoutOpen(false)}
        />
      )}

      {receipt && (
        <SaleReceiptModal
          sale={receipt.sale}
          changeCents={receipt.changeCents}
          printNote={receipt.printNote}
          onCopyWhatsApp={() => {
            void navigator.clipboard
              .writeText(formatSaleTicketText(receipt.sale))
              .then(() => onNotify('Ticket copiado. Pégalo en WhatsApp.'))
              .catch(() => onNotify('No se pudo copiar el ticket.', 'error'));
          }}
          onClose={() => setReceipt(null)}
        />
      )}
    </div>
  );
}
