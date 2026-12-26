import React, { useState } from 'react';
import { formatSaleTicketText } from '../../../application/ticket-format';
import type { SaleDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import { copyTicket } from '../../components/copy-text';
import { useHardware } from '../../components/hardware/HardwareContext';
import type { Notify } from '../../components/layout/navigation-types';
import { Button } from '../../components/ui/controls';
import { Modal } from '../../components/ui/Modal';
import { errorMessage } from '../../error-messages';
import { TicketPreview } from '../sales/ReceiptModal';

export function SaleModal({
  sale,
  workerId,
  onClose,
  onCancelled,
  onNotify,
}: {
  sale: SaleDto;
  workerId: string;
  onClose: () => void;
  onCancelled: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [asking, setAsking] = useState(false);
  const { printerStatus } = useHardware();
  const ticket = formatSaleTicketText(sale);

  const print = async () => {
    try {
      const result = await posClient.reprintSaleTicket(sale.id);
      if (!result.printed) throw new Error(result.error ?? 'No printer configured');
      onNotify('Ticket enviado a la impresora');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  const cancel = async () => {
    try {
      await posClient.voidSale({ saleId: sale.id, reason: 'Cancelada por el jefe', workerId });
      await onCancelled();
      onNotify(`Venta ${sale.folio} cancelada. El producto regresó.`);
      onClose();
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Modal
      title={`Venta ${sale.folio}`}
      subtitle={sale.status === 'voided' ? 'Está cancelada.' : undefined}
      onClose={onClose}
    >
      <div className="rounded-xl bg-hielo py-4">
        <TicketPreview text={ticket} />
      </div>
      {asking ? (
        <div className="mt-4 rounded-xl bg-chile-wash p-4">
          <p className="text-ink">
            El producto regresa a la tienda y {formatMxn(sale.totalCents)} dejan de contar. No se
            puede deshacer.
          </p>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setAsking(false)}>
              No
            </Button>
            <Button variant="danger" onClick={() => void cancel()}>
              Sí, cancelar venta
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button className="flex-1" onClick={() => copyTicket(ticket, onNotify)}>
            Copiar para WhatsApp
          </Button>
          {printerStatus !== 'simulated' && (
            <Button className="flex-1" onClick={() => void print()}>
              Imprimir
            </Button>
          )}
          {sale.status === 'completed' && (
            <Button
              variant="ghost"
              className="flex-1 text-chile"
              onClick={() => setAsking(true)}
            >
              Cancelar venta
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
