import { formatMxn, formatQty } from '../domain/format';
import type { CashCutDto, SaleDto } from './types';

function formatMxDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' });
}

/** Build human-readable receipt lines for display, WhatsApp sharing, and ESC/POS thermal printing. */
export function formatSaleTicketText(
  sale: SaleDto,
  businessName = 'MARISCOS POS - AGUASCALIENTES',
): string {
  const lines: string[] = [];
  const divider = '--------------------------------';
  lines.push(businessName);
  lines.push(`Folio: #${sale.folio} | Atendió: ${sale.workerName}`);
  lines.push(`Fecha: ${formatMxDateTime(sale.createdAt)}`);
  lines.push(`Lista: ${sale.priceList === 'wholesale' ? 'MAYOREO' : 'MENUDEO'}`);
  if (sale.customerName) {
    lines.push(`Cliente: ${sale.customerName}`);
  }
  if (sale.status === 'voided') {
    lines.push('*** VENTA CANCELADA ***');
  }
  lines.push(divider);

  for (const item of sale.items) {
    const presSuffix = item.presentationName ? ` (${item.presentationName})` : '';
    lines.push(`${item.productName}${presSuffix}`);
    lines.push(
      `  ${formatQty(item.qtyMilli, item.baseUnit)} x ${formatMxn(item.unitPriceCents)} = ${formatMxn(item.lineTotalCents)}`,
    );
  }

  lines.push(divider);
  lines.push(`TOTAL: ${formatMxn(sale.totalCents)}`);
  lines.push('Pagos:');
  for (const p of sale.payments) {
    const label =
      p.method === 'cash'
        ? 'Efectivo'
        : p.method === 'transfer'
          ? 'Transferencia'
          : p.method === 'card'
            ? 'Tarjeta'
            : 'Fiado (A cuenta)';
    lines.push(`  ${label}: ${formatMxn(p.amountCents)}`);
  }
  lines.push(divider);
  lines.push('¡Gracias por su compra!');
  lines.push('Producto fresco del mar a su mesa');
  return lines.join('\n');
}

/** Build a printable/shareable Cash Cut (Corte de Caja) ticket. */
export function formatCashCutTicketText(
  cut: CashCutDto,
  businessName = 'MARISCOS POS - CORTE DE CAJA',
): string {
  const divider = '--------------------------------';
  const cashSales = cut.expectedCashCents - cut.openingCashCents;
  const lines: string[] = [
    businessName,
    `Responsable: ${cut.workerName}`,
    `Apertura: ${formatMxDateTime(cut.openedAt)}`,
    ...(cut.closedAt ? [`Cierre: ${formatMxDateTime(cut.closedAt)}`] : ['Estado: ABIERTO']),
    divider,
    `Fondo inicial:   ${formatMxn(cut.openingCashCents)}`,
    `Efectivo turno:  ${formatMxn(cashSales)}`,
    `Esperado cajón:  ${formatMxn(cut.expectedCashCents)}`,
    ...(cut.countedCashCents !== null ? [`Contado cajón:   ${formatMxn(cut.countedCashCents)}`] : []),
    ...(cut.differenceCents !== null
      ? [
          `Diferencia:      ${cut.differenceCents === 0 ? 'EXACTO ($0.00)' : `${cut.differenceCents > 0 ? '+' : ''}${formatMxn(cut.differenceCents)}`}`,
        ]
      : []),
    divider,
    `Transferencias:  ${formatMxn(cut.expectedTransferCents)}`,
    `Tarjeta/Terminal:${formatMxn(cut.expectedCardCents)}`,
    divider,
  ];
  return lines.join('\n');
}
