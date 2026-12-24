import React, { useEffect, useState } from 'react';
import type { FridgeDto, StockMovementDto } from '../../../application/store-types';
import type { CategoryDto, ProductDto, SupplierDto, WorkerDto } from '../../../application/types';
import type { InventorySubTab, Notify } from '../../components/layout/navigation-types';
import { SectionBar } from '../../components/layout/SectionBar';
import { Button } from '../../components/ui/controls';
import { AdjustForm } from './AdjustForm';
import { CatalogTable } from './CatalogTable';
import { FridgeBoard } from './FridgeBoard';
import { PricesForm } from './PricesForm';
import { ProductForm } from './ProductForm';
import { ProductSheet } from './ProductSheet';
import { PurchaseForm } from './PurchaseForm';
import { StockLog } from './StockLog';

/** Something the rest of the program asks this page to look at: a scan, or "register purchase". */
export interface InventoryFocus {
  productId: string;
  /** Shows the product's sheet instead of only selecting it in the form. */
  openSheet: boolean;
  /** A scanned code that belongs to no product yet. */
  barcode: string;
  /** Somebody was selling and needs this to go on: the form goes back there. */
  fromSales: boolean;
  nonce: number;
}

interface InventoryPageProps {
  subTab: InventorySubTab;
  onSelectSubTab: (tab: InventorySubTab) => void;
  focus: InventoryFocus | null;
  onBackToSales: () => void;
  products: ProductDto[];
  categories: CategoryDto[];
  suppliers: SupplierDto[];
  fridges: FridgeDto[];
  movements: StockMovementDto[];
  workers: WorkerDto[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}

export function InventoryPage({
  subTab,
  onSelectSubTab,
  focus,
  onBackToSales,
  products,
  categories,
  suppliers,
  fridges,
  movements,
  workers,
  onRefresh,
  onNotify,
}: InventoryPageProps): React.JSX.Element {
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [formProductId, setFormProductId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    if (!focus) return;
    if (focus.openSheet) setSheetId(focus.productId);
    else if (focus.productId) setFormProductId(focus.productId);
  }, [focus]);

  const sheet = products.find((p) => p.id === sheetId) ?? null;
  const workerId = workers[0]?.id ?? '';
  const isForm = subTab === 'purchase' || subTab === 'adjust' || subTab === 'product';
  /** Forms go back to the view they were opened from. */
  const [lastView, setLastView] = useState<InventorySubTab>('fridges');
  useEffect(() => {
    if (!isForm) setLastView(subTab);
  }, [isForm, subTab]);

  const go = (tab: InventorySubTab, productId = '') => {
    setSheetId(null);
    setFormProductId(productId);
    if (tab === 'product') setEditingId(productId || null);
    onSelectSubTab(tab);
  };

  const closeForm = () => (focus?.fromSales ? onBackToSales() : go(lastView));

  return (
    <div className="flex h-full flex-col">
      <SectionBar<InventorySubTab>
        tabs={[
          { id: 'fridges', label: 'Refris' },
          { id: 'catalog', label: 'Productos', count: products.length },
          { id: 'log', label: 'Entradas y salidas' },
          { id: 'prices', label: 'Precios del día' },
        ]}
        active={subTab}
        onSelect={go}
      >
        <Button
          variant={subTab === 'purchase' ? 'primary' : 'secondary'}
          onClick={() => go('purchase')}
        >
          Registrar compra
        </Button>
        <Button
          variant={subTab === 'adjust' ? 'primary' : 'secondary'}
          onClick={() => go('adjust')}
        >
          Casa o merma
        </Button>
        <Button
          variant={subTab === 'product' ? 'primary' : 'secondary'}
          onClick={() => go('product')}
        >
          Nuevo producto
        </Button>
      </SectionBar>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        {subTab === 'fridges' && (
          <FridgeBoard
            fridges={fridges}
            products={products}
            categories={categories}
            onOpenProduct={setSheetId}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {subTab === 'catalog' && (
          <CatalogTable
            products={products}
            onOpenProduct={setSheetId}
            onNewProduct={() => go('product')}
          />
        )}
        {subTab === 'log' && <StockLog movements={movements} />}
        {subTab === 'prices' && (
          <PricesForm
            products={products}
            categories={categories}
            workers={workers}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {subTab === 'purchase' && (
          <PurchaseForm
            products={products}
            suppliers={suppliers}
            productId={formProductId}
            onSelectProduct={setFormProductId}
            onDone={closeForm}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {subTab === 'adjust' && (
          <AdjustForm
            initialReason={focus?.fromSales ? 'count_fix' : 'home_use'}
            products={products}
            workers={workers}
            productId={formProductId}
            onSelectProduct={setFormProductId}
            onDone={closeForm}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {subTab === 'product' && (
          <ProductForm
            key={editingId ?? 'new'}
            product={products.find((p) => p.id === editingId) ?? null}
            categories={categories}
            fridges={fridges}
            workerId={workerId}
            scannedBarcode={focus?.barcode ?? ''}
            onSaved={async (id) => {
              await onRefresh();
              go(lastView);
              setSheetId(id);
            }}
            onCancel={() => go(lastView)}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
      </div>

      {sheet && (
        <ProductSheet
          product={sheet}
          fridges={fridges}
          workerId={workerId}
          onRestock={() => go('purchase', sheet.id)}
          onTakeOut={() => go('adjust', sheet.id)}
          onEdit={() => go('product', sheet.id)}
          onClose={() => setSheetId(null)}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
