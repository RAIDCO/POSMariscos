import type { Notify } from './layout/navigation-types';

/** Copies a ticket so it can be pasted into WhatsApp. */
export function copyTicket(text: string, onNotify: Notify): void {
  void navigator.clipboard
    .writeText(text)
    .then(() => onNotify('Ticket copiado. Pégalo en WhatsApp.'))
    .catch(() => onNotify('No se pudo copiar el ticket.', 'error'));
}
