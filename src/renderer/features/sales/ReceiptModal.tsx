import React from 'react';
import { Check } from 'lucide-react';
import { formatMxn } from '../../../domain/format';
import type { SaleDto } from '../../../application/types';
import { Button } from '../../components/ui/controls';
import { Modal, ModalActions } from '../../components/ui/Modal';

export interface Receipt {
  sale: SaleDto;
  changeCents: number;
  /** Only when something went wrong with the paper. */
  printProblem: string | null;
}

export function TicketPreview({ text }: { text: string }): React.JSX.Element {
  return (
    <pre className="mx-auto max-h-80 w-fit max-w-full overflow-auto border-x border-line bg-white px-5 py-4 font-mono text-[13px] leading-snug text-ink shadow-[0_2px_10px_rgba(6,42,56,0.08)]">
      {text}
    </pre>
  );
}

export function ReceiptModal({
  receipt,
  ticketText,
  onCopy,
  onClose,
}: {
  receipt: Receipt;
  ticketText: string;
  onCopy: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { sale, changeCents, printProblem } = receipt;
  return (
    <Modal
      title={
        <span className="flex items-center gap-2.5">
          <span className="pop grid h-8 w-8 place-items-center rounded-full bg-limon text-white">
            <Check className="check-draw h-5 w-5" strokeWidth={3} />
          </span>
          Venta {sale.folio} cobrada
        </span>
      }
      onClose={onClose}
    >
      {changeCents > 0 && (
        <div className="mb-4 flex items-center justify-between rounded-xl bg-limon-wash px-4 py-2 font-bold text-limon">
          Dale de cambio
          <span className="numerals text-[56px] font-extrabold">{formatMxn(changeCents)}</span>
        </div>
      )}
      <div className="rounded-xl bg-hielo py-4">
        <TicketPreview text={ticketText} />
      </div>
      {printProblem && <p className="mt-3 text-sm font-bold text-mango">{printProblem}</p>}
      <ModalActions>
        <Button size="lg" onClick={onCopy}>
          Copiar para WhatsApp
        </Button>
        <Button size="lg" variant="primary" autoFocus onClick={onClose}>
          Siguiente cliente
        </Button>
      </ModalActions>
    </Modal>
  );
}
