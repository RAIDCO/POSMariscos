import { formatMxn, formatQty } from '../domain/format';
import type { PaymentMethod } from '../domain/pricing';
import type { BusinessProfileDto } from './store-types';
import type { CashCutDto, SaleDto } from './types';

/** One ticket, three outputs: paper (ESC/POS), the preview on screen, and the text for WhatsApp. */
export type TicketLine =
  | { kind: 'text'; text: string; align?: 'center'; big?: boolean; bold?: boolean }
  | { kind: 'pair'; left: string; right: string; big?: boolean; bold?: boolean }
  | { kind: 'rule' };

/** Characters per line of a ticket printer's normal font. */
export const TICKET_COLUMNS: Record<58 | 80, number> = { 58: 32, 80: 48 };

const FALLBACK_PROFILE: BusinessProfileDto = {
  name: 'Mariscos',
  phone: '',
  address: '',
  footer: '¡Gracias por su compra!',
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
  fiado: 'Fiado',
};

function formatMxDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-MX', {
    timeZone: 'America/Mexico_City',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function headerLines(profile: BusinessProfileDto): TicketLine[] {
  const lines: TicketLine[] = [{ kind: 'text', text: profile.name, align: 'center', big: true }];
  if (profile.address) lines.push({ kind: 'text', text: profile.address, align: 'center' });
  if (profile.phone) lines.push({ kind: 'text', text: `Tel. ${profile.phone}`, align: 'center' });
  return lines;
}

export function buildSaleTicket(
  sale: SaleDto,
  profile: BusinessProfileDto = FALLBACK_PROFILE,
): TicketLine[] {
  const lines: TicketLine[] = [...headerLines(profile), { kind: 'rule' }];
  lines.push({ kind: 'pair', left: `Folio ${sale.folio}`, right: formatMxDateTime(sale.createdAt) });
  lines.push({ kind: 'text', text: `Atendió: ${sale.workerName}` });
  if (sale.customerName) lines.push({ kind: 'text', text: `Cliente: ${sale.customerName}` });
  if (sale.priceList === 'wholesale') lines.push({ kind: 'text', text: 'Precio de mayoreo' });
  if (sale.status === 'voided') {
    lines.push({ kind: 'text', text: 'VENTA CANCELADA', align: 'center', bold: true });
  }
  lines.push({ kind: 'rule' });

  for (const item of sale.items) {
    const suffix = item.presentationName ? ` (${item.presentationName})` : '';
    lines.push({ kind: 'text', text: `${item.productName}${suffix}` });
    lines.push({
      kind: 'pair',
      left: `  ${formatQty(item.qtyMilli, item.baseUnit)} x ${formatMxn(item.unitPriceCents)}`,
      right: formatMxn(item.lineTotalCents),
    });
  }

  lines.push({ kind: 'rule' });
  lines.push({ kind: 'pair', left: 'Total', right: formatMxn(sale.totalCents), big: true });
  for (const p of sale.payments) {
    lines.push({ kind: 'pair', left: METHOD_LABEL[p.method], right: formatMxn(p.amountCents) });
  }
  if (profile.footer) {
    lines.push({ kind: 'rule' }, { kind: 'text', text: profile.footer, align: 'center' });
  }
  return lines;
}

export function buildCashCutTicket(
  cut: CashCutDto,
  profile: BusinessProfileDto = FALLBACK_PROFILE,
): TicketLine[] {
  const pair = (left: string, cents: number): TicketLine => ({
    kind: 'pair',
    left,
    right: formatMxn(cents),
  });
  const cashSales =
    cut.expectedCashCents - cut.openingCashCents - cut.cashInCents + cut.cashOutCents;

  const lines: TicketLine[] = [
    ...headerLines(profile),
    { kind: 'text', text: 'Corte de caja', align: 'center', bold: true },
    { kind: 'rule' },
    { kind: 'text', text: `Abrió: ${cut.workerName}` },
    { kind: 'text', text: `Apertura: ${formatMxDateTime(cut.openedAt)}` },
    { kind: 'text', text: cut.closedAt ? `Cierre: ${formatMxDateTime(cut.closedAt)}` : 'Caja abierta' },
    { kind: 'rule' },
    pair('Fondo inicial', cut.openingCashCents),
    pair('Cobrado en efectivo', cashSales),
  ];
  if (cut.cashInCents > 0) lines.push(pair('Entradas de dinero', cut.cashInCents));
  if (cut.cashOutCents > 0) lines.push(pair('Salidas de dinero', -cut.cashOutCents));
  lines.push({ ...pair('Debe haber', cut.expectedCashCents), bold: true } as TicketLine);
  if (cut.countedCashCents !== null) lines.push(pair('Se contó', cut.countedCashCents));
  if (cut.differenceCents !== null) {
    const label =
      cut.differenceCents === 0 ? 'Cuadró exacto' : cut.differenceCents > 0 ? 'Sobró' : 'Faltó';
    lines.push({ ...pair(label, Math.abs(cut.differenceCents)), bold: true } as TicketLine);
  }
  lines.push({ kind: 'rule' });
  lines.push(pair('Transferencias', cut.expectedTransferCents));
  lines.push(pair('Tarjeta/Terminal:', cut.expectedCardCents));

  if (cut.movements.length > 0) {
    lines.push({ kind: 'rule' });
    for (const m of cut.movements) {
      lines.push(pair(m.concept, m.direction === 'in' ? m.amountCents : -m.amountCents));
    }
  }
  return lines;
}

export function buildTestTicket(
  profile: BusinessProfileDto,
  paperWidthMm: 58 | 80,
  nowIso: string,
): TicketLine[] {
  return [
    ...headerLines(profile),
    { kind: 'text', text: 'Ticket de prueba', align: 'center', bold: true },
    { kind: 'rule' },
    { kind: 'text', text: 'Acentos: á é í ó ú ñ Ñ ü ¿ ¡' },
    { kind: 'pair', left: '  1.250 kg x $245.00', right: '$306.25' },
    { kind: 'pair', left: 'Total', right: '$306.25', big: true },
    { kind: 'rule' },
    { kind: 'text', text: `Papel de ${paperWidthMm} mm` },
    { kind: 'text', text: formatMxDateTime(nowIso) },
    { kind: 'text', text: 'Si los acentos y las orillas se ven bien, la impresora está lista.' },
  ];
}

/** Breaks on spaces; a single word longer than the paper is split. */
export function wrapTicketText(text: string, columns: number): string[] {
  const indent = /^ */.exec(text)?.[0] ?? '';
  const out: string[] = [];
  let line = indent;
  for (const word of text.trim().split(/\s+/)) {
    let rest = word;
    const gap = line.trim() ? ' ' : '';
    if (line.length + gap.length + rest.length > columns && line.trim()) {
      out.push(line);
      line = indent;
    }
    while (line.length + rest.length > columns) {
      const room = Math.max(1, columns - line.length);
      out.push(line + rest.slice(0, room));
      rest = rest.slice(room);
      line = indent;
    }
    line = line.trim() ? `${line} ${rest}` : `${line}${rest}`;
  }
  out.push(line);
  return out;
}

/** Puts the amount against the right edge, moving it to its own line when both do not fit. */
export function layoutTicketPair(left: string, right: string, columns: number): string[] {
  if (left.length + right.length + 1 <= columns) {
    return [left + ' '.repeat(columns - left.length - right.length) + right];
  }
  return [...wrapTicketText(left, columns), right.padStart(columns)];
}

export function renderTicketText(lines: readonly TicketLine[], columns = 32): string {
  return lines
    .flatMap((line) => {
      if (line.kind === 'rule') return ['-'.repeat(columns)];
      if (line.kind === 'pair') return layoutTicketPair(line.left, line.right, columns);
      const rows = wrapTicketText(line.text, columns);
      if (line.align !== 'center') return rows;
      return rows.map((r) => ' '.repeat(Math.max(0, Math.floor((columns - r.length) / 2))) + r);
    })
    .join('\n');
}

export function formatSaleTicketText(sale: SaleDto, profile?: BusinessProfileDto): string {
  return renderTicketText(buildSaleTicket(sale, profile));
}

export function formatCashCutTicketText(cut: CashCutDto, profile?: BusinessProfileDto): string {
  return renderTicketText(buildCashCutTicket(cut, profile));
}
