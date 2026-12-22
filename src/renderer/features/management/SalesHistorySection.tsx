import React, { useState } from 'react';
import { formatSaleTicketText } from '../../../application/ticket-format';
import type { CartDto, SaleDto, WorkerDto } from '../../../application/types';
import { formatMxn, formatQty } from '../../../domain/format';
import { posClient } from '../../api';
import { Badge } from '../../components/ui/Badge';
import { Button, Field } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { formatDateTime } from '../../format-time';

interface SalesHistorySectionProps {
  sales: SaleDto[];
  workers: WorkerDto[];
  activeCart: CartDto | undefined;
  onSwitchToSales: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'error') => void;
}

const METHOD: Record<string, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
  fiado: 'Fiado',
};

export function SalesHistorySection({
  sales,
  workers,
  activeCart,
  onSwitchToSales,
  onRefresh,
  onNotify,
}: SalesHistorySectionProps): React.JSX.Element {
  const [voidTarget, setVoidTarget] = useState<SaleDto | null>(null);
  const [voidMode, setVoidMode] = useState<'void_only' | 'void_and_reload'>('void_only');
  const [voidReason, setVoidReason] = useState<string>('');
  const [voidPin, setVoidPin] = useState<string>('');
  const [previewSale, setPreviewSale] = useState<SaleDto | null>(null);
  const reloadWouldWipe = voidMode === 'void_and_reload' && (activeCart?.items.length ?? 0) > 0;

  const openVoid = (sale: SaleDto, mode: 'void_only' | 'void_and_reload') => {
    setVoidTarget(sale);
    setVoidMode(mode);
    setVoidReason('');
    setVoidPin('');
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || reloadWouldWipe) return;
    const workerId = activeCart?.workerId ?? workers[0]?.id ?? 'worker';
    try {
      if (voidMode === 'void_and_reload' && activeCart) {
        await posClient.voidAndReloadSaleToCart({
          saleId: voidTarget.id,
          reason: voidReason,
          workerId,
          pin: voidPin,
          targetCartId: activeCart.id,
        });
        setVoidTarget(null);
        await onRefresh();
        onNotify(`Venta ${voidTarget.folio} cancelada. Sus productos están en la cuenta de ${activeCart.workerName}.`);
        onSwitchToSales();
      } else {
        await posClient.voidSale({ saleId: voidTarget.id, reason: voidReason, workerId, pin: voidPin });
        setVoidTarget(null);
        await onRefresh();
        onNotify(`Venta ${voidTarget.folio} cancelada. El producto regresó al refri.`);
      }
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        {sales.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-ink-muted">Todavía no hay ventas.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="num">Folio</th>
                  <th>Hora</th>
                  <th>Atendió</th>
                  <th>Cliente</th>
                  <th>Productos</th>
                  <th>Pago</th>
                  <th className="num">Total</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => {
                  const voided = s.status === 'voided';
                  return (
                    <tr key={s.id} className={voided ? 'text-ink-faint' : ''}>
                      <td className="num numerals text-xl font-bold">{s.folio}</td>
                      <td className="whitespace-nowrap text-ink-muted">{formatDateTime(s.createdAt)}</td>
                      <td className="font-bold">{s.workerName}</td>
                      <td>
                        {s.customerName ?? 'Mostrador'}
                        {s.priceList === 'wholesale' && <Badge className="ml-1.5">Mayoreo</Badge>}
                      </td>
                      <td className="max-w-72 text-[13px] text-ink-muted">
                        {s.items.map((i) => `${i.productName} ${formatQty(i.qtyMilli, i.baseUnit)}`).join(', ')}
                      </td>
                      <td className="text-[13px] whitespace-nowrap">
                        {voided ? (
                          <span title={s.voidedReason ?? ''}>
                            <Badge tone="danger">Cancelada</Badge>
                          </span>
                        ) : (
                          s.payments.map((p) => METHOD[p.method] ?? p.method).join(' y ')
                        )}
                      </td>
                      <td className={`num numerals text-xl font-bold ${voided ? 'line-through' : 'text-ink'}`}>
                        {formatMxn(s.totalCents)}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <Button size="sm" variant="ghost" onClick={() => setPreviewSale(s)}>
                          Ticket
                        </Button>
                        {!voided && (
                          <>
                            <Button size="sm" variant="ghost" onClick={() => openVoid(s, 'void_and_reload')}>
                              Corregir
                            </Button>
                            <Button size="sm" variant="ghost" className="text-chile" onClick={() => openVoid(s, 'void_only')}>
                              Cancelar
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {voidTarget && (
        <Modal
          title={voidMode === 'void_and_reload' ? `Corregir venta ${voidTarget.folio}` : `Cancelar venta ${voidTarget.folio}`}
          subtitle={
            voidMode === 'void_and_reload'
              ? `Se cancela y sus productos se cargan en la cuenta de ${activeCart?.workerName ?? 'la caja'} para cobrarla bien.`
              : `El producto regresa al refri y ${formatMxn(voidTarget.totalCents)} sale del corte.`
          }
          onClose={() => setVoidTarget(null)}
        >
          <form onSubmit={(e) => void handleConfirmVoid(e)} className="space-y-4">
            {reloadWouldWipe && (
              <p className="rounded-xl bg-chile-wash p-3 text-sm font-bold text-chile">
                La cuenta de {activeCart?.workerName} tiene productos. Cóbrala o vacíala primero, o
                elige otra cuenta en Vender.
              </p>
            )}
            <Field label="Motivo">
              <input
                type="text"
                required
                autoFocus
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Se cobró mal el peso, cambió de cliente…"
                className="field-control"
              />
            </Field>
            <Field label="PIN del encargado">
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                required
                value={voidPin}
                onChange={(e) => setVoidPin(e.target.value)}
                className="field-control max-w-48 tracking-[0.4em]"
              />
            </Field>
            <ModalActions>
              <Button variant="ghost" onClick={() => setVoidTarget(null)}>
                Volver
              </Button>
              <Button type="submit" variant="danger" disabled={reloadWouldWipe || !voidReason.trim() || !voidPin.trim()}>
                {voidMode === 'void_and_reload' ? 'Cancelar y recargar' : 'Cancelar venta'}
              </Button>
            </ModalActions>
          </form>
        </Modal>
      )}

      {previewSale && (
        <Modal title={`Ticket de la venta ${previewSale.folio}`} onClose={() => setPreviewSale(null)}>
          <pre className="max-h-96 overflow-y-auto rounded-xl border border-line bg-hielo p-4 font-mono text-[13px] leading-snug text-ink">
            {formatSaleTicketText(previewSale)}
          </pre>
          <ModalActions>
            <Button
              onClick={() => {
                void navigator.clipboard
                  .writeText(formatSaleTicketText(previewSale))
                  .then(() => onNotify('Ticket copiado para WhatsApp'))
                  .catch(() => onNotify('No se pudo copiar el ticket.', 'error'));
              }}
            >
              Copiar WhatsApp
            </Button>
            <Button
              onClick={() => {
                void posClient
                  .reprintSaleTicket(previewSale.id)
                  .then((res) =>
                    res.printed
                      ? onNotify(`Ticket #${previewSale.folio} enviado a impresora`)
                      : onNotify(res.error ?? 'No hay impresora conectada.', 'error'),
                  )
                  .catch((err) => onNotify(errorMessage(err), 'error'));
              }}
            >
              Reimprimir
            </Button>
            <Button variant="primary" autoFocus onClick={() => setPreviewSale(null)}>
              Cerrar
            </Button>
          </ModalActions>
        </Modal>
      )}
    </>
  );
}
