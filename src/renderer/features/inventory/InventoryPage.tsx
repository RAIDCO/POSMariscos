import React, { useEffect, useState } from 'react';
import type {
  AdjustmentReason,
  BatchDto,
  CategoryDto,
  ProductDto,
  SupplierDto,
  WorkerDto,
} from '../../../application/types';
import type { InventorySubTab } from '../../components/layout/navigation-types';
import { BulkPricesForm } from './BulkPricesForm';
import { CatalogAndBatchesTables } from './CatalogAndBatchesTables';
import { FridgeAlertsSection } from './FridgeAlertsSection';
import { InventoryAdjustmentForm } from './InventoryAdjustmentForm';
import { NewProductForm } from './NewProductForm';
import { PurchaseEntryForm } from './PurchaseEntryForm';

interface InventoryPageProps {
  subTab: InventorySubTab;
  onSelectSubTab: (tab: InventorySubTab) => void;
  products: ProductDto[];
  categories: CategoryDto[];
  suppliers: SupplierDto[];
  batches: BatchDto[];
  workers: WorkerDto[];
  scannedProductId?: string | undefined;
  scannedNewBarcode?: string | undefined;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

export function InventoryPage({
  subTab,
  onSelectSubTab,
  products,
  categories,
  suppliers,
  batches,
  workers,
  scannedProductId,
  scannedNewBarcode,
  onRefresh,
  onNotify,
}: InventoryPageProps): React.JSX.Element {
  const [restockProductId, setRestockProductId] = useState<string>(products[0]?.id ?? '');
  const [adjustReason, setAdjustReason] = useState<AdjustmentReason>('home_use');
  const [editingProduct, setEditingProduct] = useState<ProductDto | null>(null);
  // A scan selects that product once; afterwards "Registrar compra" on another row still wins.
  useEffect(() => {
    if (scannedProductId) setRestockProductId(scannedProductId);
  }, [scannedProductId]);
  useEffect(() => {
    if (subTab !== 'new_product') setEditingProduct(null);
  }, [subTab]);
  const effectiveProductId = restockProductId;

  const restock = (productId: string) => {
    setRestockProductId(productId);
    setAdjustReason('home_use');
    onSelectSubTab('purchase');
  };

  const handleReturnToCatalog = async () => {
    setEditingProduct(null);
    await onRefresh();
    onSelectSubTab('catalog');
  };

  return (
    <div className="h-full overflow-y-auto px-3 py-5 sm:px-6">
      {subTab === 'alerts' && (
        <FridgeAlertsSection
          lowStockProducts={products.filter((p) => p.isLowStockAlert)}
          agingProducts={products.filter((p) => p.isAgingAlert)}
          onQuickRestock={restock}
          onAdjust={(productId) => {
            setRestockProductId(productId);
            setAdjustReason('shrinkage');
            onSelectSubTab('adjust');
          }}
        />
      )}

      {subTab === 'catalog' && (
        <CatalogAndBatchesTables
          products={products}
          batches={batches}
          onQuickRestock={restock}
          onEditProduct={(prod) => {
            setEditingProduct(prod);
            onSelectSubTab('new_product');
          }}
        />
      )}

      {subTab === 'purchase' && (
        <PurchaseEntryForm
          products={products}
          suppliers={suppliers}
          initialProductId={effectiveProductId}
          onSuccess={handleReturnToCatalog}
          onNotify={onNotify}
        />
      )}

      {subTab === 'adjust' && (
        <InventoryAdjustmentForm
          products={products}
          workers={workers}
          initialProductId={effectiveProductId}
          initialReason={adjustReason}
          onSuccess={handleReturnToCatalog}
          onNotify={onNotify}
        />
      )}

      {subTab === 'bulk_prices' && (
        <BulkPricesForm
          products={products}
          workers={workers}
          onSuccess={handleReturnToCatalog}
          onNotify={onNotify}
        />
      )}

      {subTab === 'new_product' && (
        <NewProductForm
          key={editingProduct?.id ?? 'new'}
          categories={categories}
          editingProduct={editingProduct}
          scannedBarcode={scannedNewBarcode}
          onCancelEdit={() => {
            setEditingProduct(null);
            onSelectSubTab('catalog');
          }}
          onSuccess={handleReturnToCatalog}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
