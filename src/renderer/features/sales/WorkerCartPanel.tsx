import React, { useEffect, useState } from 'react';
import { PencilLine, Scale, Trash2, X } from 'lucide-react';
import type { CartDto, CartItemDto, CustomerDto } from '../../../application/types';
import { formatMxn, formatQty } from '../../../domain/format';
import type { PriceList } from '../../../domain/pricing';
import { Button, IconButton, SegmentedControl } from '../../components/ui/controls';
import { WorkerTabs } from './WorkerTabs';

interface WorkerCartPanelProps {
  carts: CartDto[];
  cart: CartDto;
  customers: CustomerDto[];
  /** `${lineKey}#${n}`: the line that just changed, so it can replay its entrance. */
  flashToken: string | null;
  mobileCartOpen: boolean;
  onCloseMobileCart: () => void;
  onSelectCart: (cartId: string) => void;
  onCreateWorker: (name: string) => Promise<void>;
  onTogglePriceList: (list: PriceList) => void;
  onSelectCustomer: (customerId: string) => void;
  onEditLineQty: (item: CartItemDto) => void;
  onEditLinePrice: (item: CartItemDto) => void;
  onRemoveItem: (cartItemId: string) => void;
  onClearCart: () => void;
  onOpenCheckout: () => void;
}

export function lineKey(productId: string, presentationId: string | null): string {
  return `${productId}:${presentationId ?? ''}`;
}

export function WorkerCartPanel(props: WorkerCartPanelProps): React.JSX.Element {
  const { cart, customers, flashToken, mobileCartOpen, onCloseMobileCart } = props;
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => setConfirmClear(false), [cart.id]);
  const empty = cart.items.length === 0;

  return (
    <>
      {mobileCartOpen && (
        <div onClick={onCloseMobileCart} className="fixed inset-0 z-40 bg-ink/40 lg:hidden" />
      )}

      <aside
        aria-label={`Cuenta de ${cart.workerName}`}
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-md shrink-0 flex-col bg-hielo transition-transform duration-200 lg:static lg:z-auto lg:w-[400px] lg:max-w-none lg:translate-x-0 lg:border-l lg:border-line xl:w-[432px] ${
          mobileCartOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="relative flex items-end after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-line">
          <div className="min-w-0 flex-1">
            <WorkerTabs
              carts={props.carts}
              activeCartId={cart.id}
              onSelectCart={props.onSelectCart}
              onCreateWorker={props.onCreateWorker}
            />
          </div>
          <IconButton label="Cerrar cuenta" onClick={onCloseMobileCart} className="mr-2 mb-1 lg:hidden">
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        <div className="flex min-h-0 flex-1 flex-col bg-surface">
          <div className="space-y-2.5 border-b border-line px-4 pt-3 pb-3">
            <div className="flex items-center justify-between gap-2">
              <SegmentedControl<PriceList>
                label="Lista de precios"
                size="sm"
                value={cart.priceList}
                onChange={props.onTogglePriceList}
                options={[
                  { value: 'retail', label: 'Menudeo' },
                  { value: 'wholesale', label: 'Mayoreo' },
                ]}
              />
              <span className="kbd text-ink-faint" title="Cambiar lista con F4">
                F4
              </span>
            </div>
            <select
              aria-label="Cliente"
              value={cart.customerId ?? ''}
              onChange={(e) => props.onSelectCustomer(e.target.value)}
              className="field-control py-2 text-sm"
            >
              <option value="">Cliente de mostrador</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.alwaysWholesale ? ', mayoreo' : ''}
                  {c.fiadoBalanceCents > 0 ? `, debe ${formatMxn(c.fiadoBalanceCents)}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {empty ? (
              <div className="flex h-full flex-col items-center justify-center px-8 text-center">
                <p className="text-base font-bold text-ink">La cuenta de {cart.workerName} está vacía</p>
                <p className="mt-1 text-sm text-ink-muted">
                  Toca un producto para pesarlo o pasa el lector de códigos.
                </p>
              </div>
            ) : (
              <ul>
                {cart.items.map((item) => {
                  const flash = Boolean(
                    flashToken?.startsWith(`${lineKey(item.productId, item.presentationId)}#`),
                  );
                  return (
                    <TicketLine
                      key={flash ? `${item.id}-${flashToken}` : item.id}
                      item={item}
                      flash={flash}
                      onEditQty={() => props.onEditLineQty(item)}
                      onEdit={() => props.onEditLinePrice(item)}
                      onRemove={() => props.onRemoveItem(item.id)}
                    />
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t-2 border-ink px-4 pt-3 pb-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-bold text-ink-muted">
                Total {cart.priceList === 'wholesale' ? 'mayoreo' : 'menudeo'}
              </span>
              <span className="numerals text-[56px] font-extrabold text-ink">{formatMxn(cart.totalCents)}</span>
            </div>

            <div className="mt-3 flex gap-2">
              {confirmClear ? (
                <>
                  <Button
                    variant="danger"
                    size="lg"
                    onClick={() => {
                      props.onClearCart();
                      setConfirmClear(false);
                    }}
                  >
                    Sí, vaciar
                  </Button>
                  <Button variant="ghost" size="lg" onClick={() => setConfirmClear(false)}>
                    No
                  </Button>
                </>
              ) : (
                <Button variant="ghost" size="lg" disabled={empty} onClick={() => setConfirmClear(true)}>
                  Vaciar
                </Button>
              )}
              <Button
                variant="money"
                size="lg"
                className="flex-1"
                disabled={empty || confirmClear}
                onClick={props.onOpenCheckout}
              >
                Cobrar
                <span className="kbd border-white/60">F9</span>
              </Button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

function TicketLine({
  item,
  flash,
  onEditQty,
  onEdit,
  onRemove,
}: {
  item: CartItemDto;
  flash: boolean;
  onEditQty: () => void;
  onEdit: () => void;
  onRemove: () => void;
}): React.JSX.Element {
  const exceedsStock = item.qtyMilli > item.availableStockMilli;
  return (
    <li
      className={`flex gap-3 border-b border-dashed border-line px-4 py-3 ${flash ? 'line-enter' : ''} ${
        exceedsStock ? 'bg-chile-wash' : ''
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[15px] leading-snug font-bold text-ink">
          {item.productName}
          {item.presentationName && (
            <span className="font-normal text-ink-muted">, {item.presentationName}</span>
          )}
        </div>
        <div className="mt-0.5 text-sm text-ink-muted tabular-nums">
          <button
            type="button"
            onClick={onEditQty}
            title="Volver a pesar o cambiar cantidad"
            className="font-bold text-cobalt hover:underline"
          >
            {formatQty(item.qtyMilli, item.baseUnit)}
          </button>{' '}
          × {formatMxn(item.effectiveUnitPriceCents)}
          {item.unitPriceOverrideCents !== null && (
            <span className="ml-2 rounded-full bg-mango-wash px-2 py-0.5 text-xs font-bold text-mango">
              precio especial
            </span>
          )}
        </div>
        {exceedsStock && (
          <div className="mt-1 text-[13px] font-bold text-chile">
            Solo hay {formatQty(item.availableStockMilli, item.baseUnit)} en refri
          </div>
        )}
      </div>
      <div className="flex flex-col items-end">
        <span className="numerals text-[26px] font-bold text-ink">{formatMxn(item.lineTotalCents)}</span>
        <div className="mt-0.5 flex">
          <IconButton label="Cambiar peso o cantidad" onClick={onEditQty}>
            <Scale className="h-4 w-4" />
          </IconButton>
          <IconButton label="Cambiar precio (pide PIN)" onClick={onEdit}>
            <PencilLine className="h-4 w-4" />
          </IconButton>
          <IconButton label={`Quitar ${item.productName}`} tone="danger" onClick={onRemove}>
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
    </li>
  );
}
