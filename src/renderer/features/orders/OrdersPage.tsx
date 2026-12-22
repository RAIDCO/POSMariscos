import React, { useState } from 'react';
import { Check, Undo2, X } from 'lucide-react';
import type { CartDto, CustomerDto, OrderDto, ProductDto } from '../../../application/types';
import { formatQty } from '../../../domain/format';
import { posClient } from '../../api';
import { LineArt } from '../../components/art/LineArt';
import type { Notify, OrdersSubTab } from '../../components/layout/navigation-types';
import { SectionBar } from '../../components/layout/SectionBar';
import { Badge } from '../../components/ui/Badge';
import { Button, EmptyState, IconButton } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { calendarParts, formatCalendarDate } from '../../format-time';
import { NewOrderForm } from './NewOrderForm';

interface OrdersPageProps {
  subTab: OrdersSubTab;
  onSelectSubTab: (tab: OrdersSubTab) => void;
  orders: OrderDto[];
  customers: CustomerDto[];
  products: ProductDto[];
  activeCart: CartDto | undefined;
  onSwitchToSales: () => void;
  onRefresh: () => Promise<void>;
  /** Product scanned while a new order is open. */
  scannedProduct: { id: string; nonce: number } | null;
  onNotify: Notify;
}

export function OrdersPage({
  subTab,
  onSelectSubTab,
  orders,
  customers,
  products,
  activeCart,
  onSwitchToSales,
  onRefresh,
  scannedProduct,
  onNotify,
}: OrdersPageProps): React.JSX.Element {
  const [showClosed, setShowClosed] = useState(false);
  const pending = orders.filter((o) => o.status === 'pending');
  const closed = orders.filter((o) => o.status !== 'pending');

  const run = async (action: () => Promise<unknown>, success?: string): Promise<boolean> => {
    try {
      await action();
      await onRefresh();
      if (success) onNotify(success);
      return true;
    } catch (err) {
      onNotify(errorMessage(err), 'error');
      return false;
    }
  };

  const closeOrder = async (order: OrderDto, status: 'completed' | 'cancelled', done: string) => {
    if (!(await run(() => posClient.updateOrderStatus(order.id, status)))) return;
    onNotify(done, 'success', {
      label: 'Deshacer',
      run: () => void run(() => posClient.updateOrderStatus(order.id, 'pending')),
    });
  };

  const handleLoadToCart = async (order: OrderDto) => {
    if (!activeCart) return;
    if (activeCart.items.length > 0) {
      onNotify(
        `La cuenta de ${activeCart.workerName} tiene productos. Cóbrala o vacíala antes de cargar el pedido.`,
        'error',
      );
      return;
    }
    const ok = await run(
      () => posClient.loadOrderIntoCart(order.id, activeCart.id),
      `Pedido cargado en la cuenta de ${activeCart.workerName}`,
    );
    if (ok) onSwitchToSales();
  };

  const bar = (
    <SectionBar<OrdersSubTab>
      tabs={[{ id: 'list', label: 'Por entregar', count: pending.length }]}
      active={subTab}
      onSelect={onSelectSubTab}
    >
      <Button
        variant={subTab === 'new_order' ? 'primary' : 'secondary'}
        onClick={() => onSelectSubTab('new_order')}
      >
        Nuevo pedido
      </Button>
    </SectionBar>
  );

  if (subTab === 'new_order') {
    return (
      <div className="flex h-full flex-col">
        {bar}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
          <NewOrderForm
            scannedProduct={scannedProduct}
            customers={customers}
            products={products}
            onSuccess={async () => {
              await onRefresh();
              onSelectSubTab('list');
            }}
            onCancel={() => onSelectSubTab('list')}
            onNotify={onNotify}
          />
        </div>
      </div>
    );
  }

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const renderOrder = (order: OrderDto) => {
    const isPending = order.status === 'pending';
    return (
      <li
        key={order.id}
        className="flex flex-wrap items-start gap-4 border-b border-line px-5 py-4 last:border-b-0"
      >
        <DateBlock ymd={order.dueAt} overdue={isPending && order.dueAt.slice(0, 10) < today} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-bold text-ink">
              {order.customerName ?? 'Cliente de mostrador'}
            </span>
            {!isPending && (
              <Badge tone={order.status === 'completed' ? 'success' : 'danger'}>
                {order.status === 'completed' ? 'Entregado' : 'Cancelado'}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-sm text-ink">
            {order.items
              .map((i) => `${i.productName} ${formatQty(i.qtyMilli, i.baseUnit)}`)
              .join(', ')}
          </p>
          {order.note && <p className="mt-1 text-sm text-ink-muted">{order.note}</p>}
        </div>
        {!isPending && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              void run(
                () => posClient.updateOrderStatus(order.id, 'pending'),
                'El pedido volvió a Por entregar',
              )
            }
          >
            <Undo2 className="h-4 w-4" /> Volver a por entregar
          </Button>
        )}
        {isPending && (
          <div className="flex items-center gap-2">
            <Button variant="primary" onClick={() => void handleLoadToCart(order)}>
              Cobrar con {activeCart?.workerName ?? 'caja'}
            </Button>
            <IconButton
              label="Marcar entregado sin cobrar aquí"
              onClick={() => void closeOrder(order, 'completed', 'Pedido marcado como entregado')}
            >
              <Check className="h-4 w-4" />
            </IconButton>
            <IconButton
              label="Cancelar pedido"
              tone="danger"
              onClick={() => void closeOrder(order, 'cancelled', 'Pedido cancelado')}
            >
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="flex h-full flex-col">
      {bar}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-5 sm:px-6">
        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
          {pending.length === 0 ? (
            <div className="pt-8">
              <LineArt name="bag" className="mx-auto h-16 w-16 text-line-strong" />
              <EmptyState
                title="No hay pedidos por entregar"
                action={
                  <Button variant="primary" onClick={() => onSelectSubTab('new_order')}>
                    Anotar un pedido
                  </Button>
                }
              >
                Anota aquí los encargos de restaurantes o los apartados del fin de semana.
              </EmptyState>
            </div>
          ) : (
            <ul>{[...pending].sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map(renderOrder)}</ul>
          )}
        </section>

        {closed.length > 0 && (
          <section>
            <Button variant="ghost" size="sm" onClick={() => setShowClosed((v) => !v)}>
              {showClosed ? 'Ocultar' : 'Ver'} entregados y cancelados ({closed.length})
            </Button>
            {showClosed && (
              <ul className="mt-2 overflow-hidden rounded-2xl border border-line bg-surface opacity-80">
                {closed.map(renderOrder)}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function DateBlock({ ymd, overdue }: { ymd: string; overdue: boolean }): React.JSX.Element {
  const parts = calendarParts(ymd);
  return (
    <div
      title={formatCalendarDate(ymd)}
      className={`w-16 shrink-0 rounded-xl py-1.5 text-center ${overdue ? 'bg-chile-wash text-chile' : 'bg-hielo text-ink'}`}
    >
      <div className="text-xs font-bold capitalize">{parts?.weekday ?? ''}</div>
      <div className="numerals text-[34px] font-extrabold">{parts?.day ?? ymd}</div>
      <div className="text-xs font-bold">{overdue ? 'atrasado' : (parts?.month ?? '')}</div>
    </div>
  );
}
