import { useCallback, useEffect, useRef } from 'react';
import type { ProductDto } from '../../../application/types';
import type { Notify } from '../../components/layout/navigation-types';
import { isReadyToSell } from '../../components/products/readiness';
import { findByBarcode, resolveScanAction } from './barcode-lookup';
import type { WeighTarget } from './WeighModal';

export interface ScanRequest {
  barcode: string;
  nonce: number;
}

/** One path for every barcode: the global USB scanner and Enter in the search box. */
export function useBarcodeSale({
  products,
  scanRequest,
  busy,
  setLine,
  whenReady,
  onWeigh,
  onNotify,
}: {
  products: ProductDto[];
  scanRequest: ScanRequest | null;
  /** A payment or a special price is open and must not be interrupted. */
  busy: boolean;
  setLine: (
    product: ProductDto,
    qtyMilli: number,
    presentationId: string | null,
    mode: 'add',
  ) => Promise<boolean>;
  whenReady: (product: ProductDto, next: (product: ProductDto) => void) => void;
  /** Called with null first, to close whatever was open from the previous product. */
  onWeigh: (target: WeighTarget | null) => void;
  onNotify: Notify;
}): (code: string) => Promise<boolean> {
  const handleBarcode = useCallback(
    async (code: string): Promise<boolean> => {
      if (busy) {
        onNotify('Termina lo que tienes abierto y vuelve a pasar el producto.', 'error');
        return false;
      }
      const match = findByBarcode(products, code);
      if (!match) {
        onNotify(`El código ${code} no está registrado. El jefe lo agrega en Productos.`, 'error');
        return false;
      }
      onWeigh(null);
      const action = resolveScanAction(match);
      if (action.kind === 'add' && isReadyToSell(match.product)) {
        return setLine(match.product, action.addMilli, action.presentationId, 'add');
      }
      whenReady(match.product, (product) => {
        if (action.kind === 'weigh') onWeigh({ product, pres: action.presentation });
        else void setLine(product, action.addMilli, action.presentationId, 'add');
      });
      return true;
    },
    [products, busy, setLine, whenReady, onWeigh, onNotify],
  );

  const handled = useRef<number | null>(null);
  useEffect(() => {
    if (!scanRequest || handled.current === scanRequest.nonce) return;
    handled.current = scanRequest.nonce;
    void handleBarcode(scanRequest.barcode);
  }, [scanRequest, handleBarcode]);

  return handleBarcode;
}
