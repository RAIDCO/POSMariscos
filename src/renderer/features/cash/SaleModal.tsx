import React, { useState } from 'react';
import type { BusinessProfileDto } from '../../../application/store-types';
import { formatSaleTicketText } from '../../../application/ticket-format';
import type { CartDto, SaleDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, PinInput } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { TicketPreview } from '../sales/ReceiptModal';

type Step = 'view' | 'fix' | 'cancel';

export function SaleModal({
  sale,
  activeCart,
  workerId,
  business,
  onSwitchToSales,
  onClose,
  onRefresh,
  onNotify,
}: {
  sale: SaleDto;
  activeCart: CartDto | undefined;
  workerId: string;
  business: BusinessProfileDto;
  onSwitchToSales: () => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [step, setStep] = useState<Step>('view');
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const ticket = formatSaleTicketText(sale, business);
  const cartBusy = step === 'fix' && (activeCart?.items.length ?? 0) > 0;

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const input = { saleId: sale.id, reason: reason.trim(), workerId, pin };
      if (step === 'fix' && activeCart) {
        await posClient.voidAndReloadSaleToCart({
          ...input,
          targetCartId: activeCart.id,
        });
        await onRefresh();
        onNotify(`Corrige la cuenta de ${activeCart.workerName} y vuelve a cobrar.`);
        onSwitchToSales();
      } else {
        await posClient.voidSale(input);
        await onRefresh();
        onNotify(`Venta ${sale.folio} cancelada. El producto regresó al inventario.`);
        onClose();
      }
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  if (step !== 'view') {
    return (
      <Modal
        title={
          step === 'fix' ? `Corregir la venta ${sale.folio}` : `Cancelar la venta ${sale.folio}`
        }
        subtitle={
          step === 'fix'
            ? `Se cancela y sus productos pasan a la cuenta de ${activeCart?.workerName ?? 'la caja'}, para cobrarla bien.`
            : `El producto regresa al inventario y ${formatMxn(sale.totalCents)} salen del corte.`
        }
        onClose={onClose}
      >
        <form onSubmit={(e) => void confirm(e)} className="space-y-4">
          {cartBusy && (
            <p className="rounded-xl bg-chile-wash p-3 text-sm font-bold text-chile">
              La cuenta de {activeCart?.workerName} tiene productos. Cóbrala o vacíala primero, o
              elige otra cuenta en Vender.
            </p>
          )}
          <Field label="¿Por qué?">
            <input
              type="text"
              required
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Se cobró mal el peso, el cliente se arrepintió…"
              className="field-control"
            />
          </Field>
          <Field label="PIN del encargado">
            <PinInput value={pin} onChange={setPin} />
          </Field>
          <ModalActions>
            <Button variant="ghost" onClick={() => setStep('view')}>
              Volver
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={cartBusy || !reason.trim() || !pin.trim()}
            >
              {step === 'fix' ? 'Cancelar y corregir' : 'Cancelar venta'}
            </Button>
          </ModalActions>
        </form>
      </Modal>
    );
  }

  return (
    <Modal
      title={`Venta ${sale.folio}`}
      subtitle={sale.voidedReason ? `Cancelada: ${sale.voidedReason}` : undefined}
      onClose={onClose}
    >
      <div className="rounded-xl bg-hielo py-4">
        <TicketPreview text={ticket} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button
          onClick={() => {
            void navigator.clipboard
              .writeText(ticket)
              .then(() => onNotify('Ticket copiado. Pégalo en WhatsApp.'))
              .catch(() => onNotify('No se pudo copiar el ticket.', 'error'));
          }}
        >
          Copiar para WhatsApp
        </Button>
        <Button
          onClick={() => {
            void posClient
              .reprintSaleTicket(sale.id)
              .then((r) =>
                r.printed
                  ? onNotify('Ticket enviado a la impresora')
                  : onNotify(errorMessage(r.error ?? 'No printer configured'), 'error'),
              )
              .catch((err) => onNotify(errorMessage(err), 'error'));
          }}
        >
          Imprimir
        </Button>
        {sale.status === 'completed' && (
          <>
            <Button variant="ghost" onClick={() => setStep('fix')}>
              Corregir
            </Button>
            <Button variant="ghost" className="text-chile" onClick={() => setStep('cancel')}>
              Cancelar venta
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
