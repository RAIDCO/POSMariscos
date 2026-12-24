import type { Notify } from './layout/navigation-types';

/** Copies a ticket or a cash cut so it can be pasted into WhatsApp. */
export function copyText(text: string, what: 'Ticket' | 'Corte', onNotify: Notify): void {
  void navigator.clipboard
    .writeText(text)
    .then(() => onNotify(`${what} copiado. Pégalo en WhatsApp.`))
    .catch(() => onNotify(`No se pudo copiar el ${what.toLowerCase()}.`, 'error'));
}
