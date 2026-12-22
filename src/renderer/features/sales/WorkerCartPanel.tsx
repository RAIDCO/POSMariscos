import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { CartDto, CartItemDto, CustomerDto, ProductDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import type { PriceList } from '../../../domain/pricing';
import { Button, IconButton, SegmentedControl } from '../../components/ui/controls';
import { LineArt } from '../../components/art/LineArt';
import { CartLine } from './CartLine';
import { lineKey } from './useCartActions';
import { WorkerTabs } from './WorkerTabs';

interface WorkerCartPanelProps {
  carts: CartDto[];
  cart: CartDto;
  customers: CustomerDto[];
  products: ProductDto[];
  /** `${lineKey}#${n}`: the line that just changed, so it can replay its entrance. */
  flashToken: string | null;
  mobileCartOpen: boolean;
  onCloseMobileCart: () => void;
  onSelectCart: (cartId: string) => void;
  onCreateWorker: (name: string) => Promise<void>;
  onTogglePriceList: (list: PriceList) => void;
  onSelectCustomer: (customerId: string) => void;
  onEditLineQty: (item: CartItemDto) => void;
  onSetLineQty: (item: CartItemDto, qtyMilli: number) => void;
  onEditLinePrice: (item: CartItemDto) => void;
  onRemoveItem: (item: CartItemDto) => void;
  onClearCart: () => void;
  onOpenCheckout: () => void;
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
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-md shrink-0 flex-col bg-hielo transition-transform duration-200 lg:static lg:z-auto lg:w-[392px] lg:max-w-none lg:translate-x-0 lg:border-l lg:border-line xl:w-[428px] ${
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
          <IconButton
            label="Cerrar cuenta"
            onClick={onCloseMobileCart}
            className="mr-2 mb-1 lg:hidden"
          >
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        <div className="flex min-h-0 flex-1 flex-col bg-surface">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <select
              aria-label="Cliente"
              value={cart.customerId ?? ''}
              onChange={(e) => props.onSelectCustomer(e.target.value)}
              className="field-control min-w-0 flex-1 truncate py-2 text-sm"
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
            <span title="También con la tecla F4">
              <SegmentedControl<PriceList>
                label="Lista de precios"
                value={cart.priceList}
                onChange={props.onTogglePriceList}
                options={[
                  { value: 'retail', label: 'Menudeo' },
                  { value: 'wholesale', label: 'Mayoreo' },
                ]}
              />
            </span>
          </div>

          {cart.priceList === 'wholesale' && (
            <div className="flex items-center justify-between gap-2 border-b border-line bg-mango-wash py-1.5 pr-2 pl-4 text-sm font-bold text-mango">
              Precios de mayoreo
              <Button size="sm" onClick={() => props.onTogglePriceList('retail')}>
                Volver a menudeo
              </Button>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {empty ? (
              <div className="flex h-full flex-col items-center justify-center px-8 py-6 text-center">
                <LineArt name="basket" className="h-16 w-16 text-line-strong" />
                <p className="mt-3 text-base font-bold text-ink">
                  La cuenta de {cart.workerName} está vacía
                </p>
                <p className="mt-1 text-sm text-ink-muted">
                  Toca un producto o pásalo por el lector.
                </p>
              </div>
            ) : (
              <ul>
                {cart.items.map((item) => {
                  const flash = Boolean(
                    flashToken?.startsWith(`${lineKey(item.productId, item.presentationId)}#`),
                  );
                  return (
                    <CartLine
                      key={flash ? `${item.id}-${flashToken}` : item.id}
                      item={item}
                      product={props.products.find((p) => p.id === item.productId)}
                      flash={flash}
                      onEditQty={() => props.onEditLineQty(item)}
                      onSetQty={(qty) => props.onSetLineQty(item, qty)}
                      onEditPrice={() => props.onEditLinePrice(item)}
                      onRemove={() => props.onRemoveItem(item)}
                    />
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t-2 border-ink px-4 pt-3 pb-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-bold text-ink-muted">Total</span>
              <span className="numerals text-[56px] font-extrabold text-ink">
                {formatMxn(cart.totalCents)}
              </span>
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
                <Button
                  variant="ghost"
                  size="lg"
                  disabled={empty}
                  onClick={() => setConfirmClear(true)}
                >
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
