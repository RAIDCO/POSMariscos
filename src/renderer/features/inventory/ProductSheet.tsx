import React, { useState } from 'react';
import type { FridgeDto } from '../../../application/store-types';
import type { ProductDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { PrepareModal } from '../../components/products/PrepareModal';
import { ProductPicture } from '../../components/products/ProductPicture';
import {
  isReadyToSell,
  needsPrice,
  prepareLabel,
  stockText,
} from '../../components/products/readiness';
import { Button, ChoiceChip, FieldGroup, PinInput } from '../../components/ui/controls';
import { Modal } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { dayHeading, formatTime } from '../../format-time';

/** Everything about one product, and everything that can be done with it. */
export function ProductSheet({
  product,
  fridges,
  workerId,
  onRestock,
  onTakeOut,
  onEdit,
  onClose,
  onRefresh,
  onNotify,
}: {
  product: ProductDto;
  fridges: FridgeDto[];
  workerId: string;
  onRestock: () => void;
  onTakeOut: () => void;
  onEdit: () => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [removing, setRemoving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [pin, setPin] = useState('');
  const unit = product.baseUnit === 'kg' ? 'kg' : 'pza';

  const run = async (action: () => Promise<void>, done: string): Promise<boolean> => {
    try {
      await action();
      await onRefresh();
      onNotify(done);
      return true;
    } catch (err) {
      onNotify(errorMessage(err), 'error');
      return false;
    }
  };

  const facts: [string, string][] = [
    ...(needsPrice(product)
      ? ([['Precio', 'Se pregunta al venderlo']] as [string, string][])
      : ([
          ['Precio menudeo', `${formatMxn(product.retailPriceCents)} por ${unit}`],
          ['Precio mayoreo', `${formatMxn(product.wholesalePriceCents)} por ${unit}`],
        ] as [string, string][])),
    [
      'Última entrada',
      product.lastEntryAt
        ? `${dayHeading(product.lastEntryAt)}, ${formatTime(product.lastEntryAt)}`
        : 'Todavía no hay compras',
    ],
    ...(product.latestCostPerUnitCents !== null
      ? ([['Último costo', `${formatMxn(product.latestCostPerUnitCents)} por ${unit}`]] as [
          string,
          string,
        ][])
      : []),
    ...(product.barcode ? ([['Código de barras', product.barcode]] as [string, string][]) : []),
    ...(product.presentations.length > 0
      ? ([['Se vende también en', product.presentations.map((p) => p.name).join(', ')]] as [
          string,
          string,
        ][])
      : []),
  ];

  if (preparing) {
    return (
      <PrepareModal
        product={product}
        workerId={workerId}
        saveLabel="Guardar"
        onReady={async () => {
          await onRefresh();
          onNotify(`${product.name} ya se puede vender`);
          setPreparing(false);
        }}
        onClose={() => setPreparing(false)}
        onNotify={onNotify}
      />
    );
  }

  return (
    <Modal
      title={
        <span className="flex items-center gap-4">
          <ProductPicture product={product} size="lg" />
          <span>
            <span className="text-xl">{product.name}</span>
            <span className="block text-sm font-normal text-ink-muted">
              {product.categoryName ?? 'Sin categoría'}
            </span>
            <span className="numerals mt-1 block text-[34px] font-extrabold text-ink">
              {stockText(product)}
            </span>
          </span>
        </span>
      }
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      {!isReadyToSell(product) && (
        <Button
          variant="primary"
          size="lg"
          className="mb-2 w-full"
          onClick={() => setPreparing(true)}
        >
          {prepareLabel(product)}
        </Button>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Button variant={isReadyToSell(product) ? 'primary' : 'secondary'} onClick={onRestock}>
          Registrar compra
        </Button>
        <Button onClick={onTakeOut} disabled={product.stockMilli <= 0}>
          Casa o merma
        </Button>
        <Button onClick={onEdit}>Editar</Button>
      </div>

      <dl className="mt-5 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-line py-2">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="text-right font-bold text-ink select-text">{value}</dd>
          </div>
        ))}
      </dl>

      <FieldGroup label="¿En qué refri está?" className="mt-4">
        <div className="flex flex-wrap gap-1.5">
          {[...fridges, null].map((fridge) => (
            <ChoiceChip
              key={fridge?.id ?? 'none'}
              selected={product.fridgeId === (fridge?.id ?? null)}
              onClick={() =>
                void run(
                  () => posClient.setProductFridge(product.id, fridge?.id ?? null),
                  fridge
                    ? `${product.name} ahora está en ${fridge.name}`
                    : `${product.name} quedó sin refri`,
                )
              }
            >
              {fridge?.name ?? 'Ninguno'}
            </ChoiceChip>
          ))}
        </div>
      </FieldGroup>

      <div className="mt-5 border-t border-line pt-3">
        {removing ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () => posClient.archiveProduct(product.id, workerId, pin),
                `${product.name} ya no se vende`,
              ).then((ok) => ok && onClose());
            }}
          >
            <p className="w-full text-sm text-ink">
              Deja de aparecer para vender. Sus ventas anteriores no se borran.
            </p>
            <PinInput value={pin} onChange={setPin} autoFocus placeholder="PIN" className="w-32" />
            <Button type="submit" variant="danger" disabled={pin.trim() === ''}>
              Quitar producto
            </Button>
            <Button variant="ghost" onClick={() => setRemoving(false)}>
              No
            </Button>
          </form>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 text-chile"
            onClick={() => setRemoving(true)}
          >
            Ya no vendo este producto
          </Button>
        )}
      </div>
    </Modal>
  );
}
