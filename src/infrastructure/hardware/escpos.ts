import {
  layoutTicketPair,
  TICKET_COLUMNS,
  type TicketLine,
  wrapTicketText,
} from '../../application/ticket-format';

/** Code page 850, the Western European table that ticket printers of any brand include. */
const CP850: Record<string, number> = {
  á: 0xa0, é: 0x82, í: 0xa1, ó: 0xa2, ú: 0xa3, ñ: 0xa4, ü: 0x81,
  Á: 0xb5, É: 0x90, Í: 0xd6, Ó: 0xe0, Ú: 0xe9, Ñ: 0xa5, Ü: 0x9a,
  '¿': 0xa8, '¡': 0xad, '°': 0xf8, '½': 0xab, '¼': 0xac, '¾': 0xf3, '×': 0x9e, ç: 0x87, Ç: 0x80,
};

const TYPOGRAPHIC: Record<string, string> = {
  '“': '"', '”': '"', '‘': "'", '’': "'", '–': '-', '—': '-', '…': '...', '•': '*',
};

/** Tickets sent as UTF-8 print accents as garbage, so every character is translated to one byte. */
export function encodeCp850(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text.normalize('NFC')) {
    const mapped = TYPOGRAPHIC[char] ?? char;
    for (const c of mapped) {
      const code = c.codePointAt(0) ?? 0x3f;
      const known = CP850[c];
      if (known !== undefined) bytes.push(known);
      else if (code >= 0x20 && code < 0x7f) bytes.push(code);
      else {
        const plain = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const plainCode = plain.length === 1 ? (plain.codePointAt(0) ?? 0x3f) : 0x3f;
        bytes.push(plainCode >= 0x20 && plainCode < 0x7f ? plainCode : 0x3f);
      }
    }
  }
  return bytes;
}

const ESC = 0x1b;
const GS = 0x1d;
const FS = 0x1c;
const LF = 0x0a;

const INIT = [ESC, 0x40];
/** Leaves Chinese character mode (on by default in many cheap printers) and picks code page 850. */
const WESTERN_TEXT = [FS, 0x2e, ESC, 0x74, 0x02];
/** The drawer cable can be wired to either pin, so both get a pulse. */
const DRAWER_PULSE = [ESC, 0x70, 0x00, 0x19, 0xfa, ESC, 0x70, 0x01, 0x19, 0xfa];
const FEED_AND_CUT = [LF, LF, LF, GS, 0x56, 0x42, 0x00];

const bold = (on: boolean) => [ESC, 0x45, on ? 1 : 0];
const center = (on: boolean) => [ESC, 0x61, on ? 1 : 0];
const size = (big: boolean) => [GS, 0x21, big ? 0x11 : 0x00];

export function buildDrawerPulse(): Uint8Array {
  return Uint8Array.from([...INIT, ...DRAWER_PULSE]);
}

export function buildEscPosTicket(
  lines: readonly TicketLine[],
  options: { paperWidthMm: 58 | 80; openCashDrawer?: boolean | undefined },
): Uint8Array {
  const columns = TICKET_COLUMNS[options.paperWidthMm];
  const bytes: number[] = [...INIT];
  if (options.openCashDrawer) bytes.push(...DRAWER_PULSE);
  bytes.push(...WESTERN_TEXT);

  const writeRow = (row: string) => bytes.push(...encodeCp850(row), LF);
  for (const line of lines) {
    if (line.kind === 'rule') {
      writeRow('-'.repeat(columns));
      continue;
    }
    // Big text is twice as wide, so half as many characters fit.
    const width = line.big ? Math.floor(columns / 2) : columns;
    const isCentered = line.kind === 'text' && line.align === 'center';
    if (isCentered) bytes.push(...center(true));
    if (line.big) bytes.push(...size(true));
    if (line.bold) bytes.push(...bold(true));
    const rows =
      line.kind === 'pair'
        ? layoutTicketPair(line.left, line.right, width)
        : wrapTicketText(line.text, width);
    rows.forEach(writeRow);
    if (line.bold) bytes.push(...bold(false));
    if (line.big) bytes.push(...size(false));
    if (isCentered) bytes.push(...center(false));
  }
  bytes.push(...FEED_AND_CUT);
  return Uint8Array.from(bytes);
}
