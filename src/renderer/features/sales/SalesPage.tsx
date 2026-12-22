import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatSaleTicketText } from '../../../application/ticket-format';
import type { BusinessProfileDto } from '../../../application/store-types';
import type {
  CartDto,
  CartItemDto,
  CategoryDto,
  CustomerDto,
  ProductDto,
} from '../../../application/types';
import type { PaymentLine, PriceList } from '../../../domain/pricing';
import { posClient } from '../../api';
import type { PrinterStatus } from '../../components/hardware/HardwareContext';
import type { Notify } from '../../components/layout/navigation-types';
import { searchProducts } from '../../components/products/product-search';
import { errorMessage } from '../../error-messages';
import { findByBarcode, resolveScanAction } from './barcode-lookup';
import { CheckoutModal } from './CheckoutModal';
import { MobileCartBar } from './MobileCartBar';
import { PriceOverrideModal } from './PriceOverrideModal';
import { EVERYTHING, FAVORITES, ProductCatalogGrid } from './ProductCatalogGrid';
import { type Receipt, ReceiptModal } from './ReceiptModal';
import { WeighModal, type WeighTarget } from './WeighModal';
import { useCartActions } from './useCartActions';
import { useSalesShortcuts } from './useSalesShortcuts';
import { WorkerCartPanel } from './WorkerCartPanel';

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
  business: BusinessProfileDto;
  cashOpen: boolean;
  onOpenCash: () => void;
  onRestock: (productId: string) => void;
  onNewProduct: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}

export function SalesPage({
  carts,
  activeCartId,
  onSelectCart,
  onCreateWorker,
  products,
  categories,
  customers,
  printerStatus,
  scanRequest,
  business,
  cashOpen,
  onOpenCash,
  onRestock,
  onNewProduct,
  onRefresh,
  onNotify,
}: SalesPageProps): React.JSX.Element {
  const activeCart = carts.find((c) => c.id === activeCartId) ?? carts[0];
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState(FAVORITES);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [weighTarget, setWeighTarget] = useState<WeighTarget | null>(null);
  const [overrideItem, setOverrideItem] = useState<CartItemDto | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const { run, setLine, flashToken } = useCartActions(carts, activeCart, onRefresh, onNotify);

  const modalOpen = Boolean(weighTarget || overrideItem || checkoutOpen || receipt);

  /** One path for every barcode: the global USB scanner and Enter in the search box. */
  const handleBarcode = useCallback(
    async (code: string): Promise<boolean> => {
      if (checkoutOpen || overrideItem) {
        onNotify('Termina lo que tienes abierto y vuelve a pasar el producto.', 'error');
        return false;
      }
      const match = findByBarcode(products, code);
      if (!match) {
        onNotify(`El código ${code} no está registrado. Agrégalo en Inventario.`, 'error');
        return false;
      }
      setReceipt(null);
      const action = resolveScanAction(match);
      if (action.kind === 'weigh') {
        setWeighTarget({ product: match.product, pres: action.presentation });
        return true;
      }
      setWeighTarget(null);
      return setLine(match.product, action.addMilli, action.presentationId, 'add');
    },
    [products, setLine, onNotify, checkoutOpen, overrideItem],
  );

  const handledScan = useRef<number | null>(null);
  useEffect(() => {
    if (!scanRequest || handledScan.current === scanRequest.nonce) return;
    handledScan.current = scanRequest.nonce;
    void handleBarcode(scanRequest.barcode);
  }, [scanRequest, handleBarcode]);

  const togglePriceList = (list: PriceList) => {
    if (activeCart) void run(() => posClient.setCartPriceList(activeCart.id, list));
  };
  const openCheckout = () => {
    if (!activeCart || activeCart.items.length === 0) return;
    setMobileCartOpen(false);
    setCheckoutOpen(true);
  };
  useSalesShortcuts(!modalOpen, {
    onSearch: () => searchInputRef.current?.focus(),
    onTogglePriceList: () =>
      togglePriceList(activeCart?.priceList === 'retail' ? 'wholesale' : 'retail'),
    onCheckout: openCheckout,
  });

  if (!activeCart) {
    return <div className="p-8 text-ink-muted">No hay cuentas abiertas.</div>;
  }

  const searching = searchQuery.trim() !== '';
  const favorites = products.filter((p) => p.fastKey);
  const category =
    selectedCategoryId === FAVORITES && favorites.length === 0 ? EVERYTHING : selectedCategoryId;
  const shownProducts = searching
    ? searchProducts(products, searchQuery)
    : category === FAVORITES
      ? favorites
      : products.filter((p) => category === EVERYTHING || p.categoryId === category);

  const handleSearchEnter = async () => {
    const text = searchQuery.trim();
    if (!text) return;
    if (/^\d{4,}$/.test(text)) {
      if (await handleBarcode(text)) setSearchQuery('');
    } else if (shownProducts[0]) {
      setWeighTarget({ product: shownProducts[0], pres: null });
    }
  };

  const handleConfirmSale = async (
    payments: PaymentLine[],
    printTicket: boolean,
    changeCents: number,
  ) => {
    try {
      const { sale, printResult } = await posClient.completeSale({
        cartId: activeCart.id,
        payments,
        printReceipt: printTicket,
      });
      setCheckoutOpen(false);
      const printProblem =
        printTicket && printerStatus === 'ready' && !printResult.printed
          ? `El ticket no salió en papel${printResult.error ? ` (${errorMessage(printResult.error)})` : ''}. La venta sí quedó guardada.`
          : null;
      setReceipt({ sale, changeCents, printProblem });
      setSearchQuery('');
      await onRefresh();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden lg:flex-row">
      <ProductCatalogGrid
        products={shownProducts}
        categories={categories.filter((c) => products.some((p) => p.categoryId === c.id))}
        hasFavorites={favorites.length > 0}
        cart={activeCart}
        selectedCategoryId={category}
        onSelectCategory={(id) => {
          setSearchQuery('');
          setSelectedCategoryId(id);
        }}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchEnter={() => void handleSearchEnter()}
        onQuickAdd={(prod, milli, presId) => void setLine(prod, milli, presId, 'add')}
        onOpenProduct={(product, pres) => setWeighTarget({ product, pres })}
        onRestock={onRestock}
        onNewProduct={onNewProduct}
        cashOpen={cashOpen}
        onOpenCash={onOpenCash}
        searchInputRef={searchInputRef}
      />

      <MobileCartBar cart={activeCart} onOpen={() => setMobileCartOpen(true)} />

      <WorkerCartPanel
        carts={carts}
        cart={activeCart}
        customers={customers}
        products={products}
        flashToken={flashToken}
        mobileCartOpen={mobileCartOpen}
        onCloseMobileCart={() => setMobileCartOpen(false)}
        onSelectCart={onSelectCart}
        onCreateWorker={onCreateWorker}
        onTogglePriceList={togglePriceList}
        onSelectCustomer={(custId) =>
          void run(() => posClient.setCartCustomer(activeCart.id, custId === '' ? null : custId))
        }
        onEditLineQty={(item) => {
          const prod = products.find((p) => p.id === item.productId);
          if (!prod) return;
          const pres = prod.presentations.find((pr) => pr.id === item.presentationId) ?? null;
          setWeighTarget({
            product: prod,
            pres,
            mode: 'replace',
            initialQtyMilli: item.qtyMilli,
          });
        }}
        onSetLineQty={(item, qty) => {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) void setLine(prod, qty, item.presentationId, 'replace');
        }}
        onEditLinePrice={setOverrideItem}
        onRemoveItem={(itemId) => void run(() => posClient.removeCartItem(itemId))}
        onClearCart={() => void run(() => posClient.clearCart(activeCart.id))}
        onOpenCheckout={openCheckout}
      />

      {weighTarget && (
        <WeighModal
          product={weighTarget.product}
          presentation={weighTarget.pres}
          priceList={activeCart.priceList}
          mode={weighTarget.mode}
          initialQtyMilli={weighTarget.initialQtyMilli}
          onConfirm={(milli, presentationId) => {
            const { product, mode } = weighTarget;
            setWeighTarget(null);
            void setLine(product, milli, presentationId, mode ?? 'add');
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
                await posClient.setCartItemPriceOverride(
                  overrideItem.id,
                  cents,
                  activeCart.workerId,
                  pin,
                );
                setOverrideItem(null);
                await onRefresh();
                onNotify('Precio especial aplicado');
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
          customers={customers}
          printerStatus={printerStatus}
          onSelectCustomer={(id) => void run(() => posClient.setCartCustomer(activeCart.id, id))}
          onConfirm={handleConfirmSale}
          onClose={() => setCheckoutOpen(false)}
        />
      )}

      {receipt && (
        <ReceiptModal
          receipt={receipt}
          ticketText={formatSaleTicketText(receipt.sale, business)}
          onCopy={() => {
            void navigator.clipboard
              .writeText(formatSaleTicketText(receipt.sale, business))
              .then(() => onNotify('Ticket copiado. Pégalo en WhatsApp.'))
              .catch(() => onNotify('No se pudo copiar el ticket.', 'error'));
          }}
          onClose={() => setReceipt(null)}
        />
      )}
    </div>
  );
}
