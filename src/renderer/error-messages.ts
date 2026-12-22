/**
 * Turns backend / validation errors into short Spanish messages a counter worker can act on.
 * The main process speaks English internally; the counter never should.
 */

const ELECTRON_PREFIX = /^Error invoking remote method '[^']+':\s*/;
const ERROR_PREFIX = /^(?:[A-Za-z]*Error:\s*)+/;

function formatMilli(raw: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  return (n / 1000).toLocaleString('es-MX', { maximumFractionDigits: 3 });
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Mexico_City',
  });
}

const RULES: { match: RegExp; message: (m: RegExpMatchArray) => string }[] = [
  { match: /Invalid manager PIN/i, message: () => 'PIN incorrecto. Pide al encargado que lo escriba.' },
  {
    match: /Manager PIN is required/i,
    message: () => 'Esta acción necesita el PIN del encargado.',
  },
  {
    match: /PIN locked due to failed attempts until (\S+)/i,
    message: (m) =>
      `PIN bloqueado por intentos fallidos. Vuelve a intentar a las ${formatTime(m[1] ?? '')}.`,
  },
  {
    match: /Insufficient stock: requested (\d+), available (\d+)/i,
    message: (m) =>
      `No alcanza la existencia: se pidieron ${formatMilli(m[1] ?? '')} y hay ${formatMilli(m[2] ?? '')}. Ajusta la cantidad o registra la compra.`,
  },
  {
    match: /Cannot complete a sale with an empty cart/i,
    message: () => 'La cuenta está vacía. Agrega productos antes de cobrar.',
  },
  {
    match: /Payments do not match sale total/i,
    message: () => 'Los pagos no suman el total de la venta.',
  },
  {
    match: /customer must be selected when selling on fiado/i,
    message: () => 'Elige un cliente en la cuenta para poder anotar a fiado.',
  },
  {
    match: /payment exceeds current balance/i,
    message: () => 'El abono es mayor que lo que debe el cliente.',
  },
  {
    match: /Fiado balance cannot become negative/i,
    message: () => 'El saldo de fiado no puede quedar en negativo.',
  },
  { match: /already an open cash cut/i, message: () => 'Ya hay una caja abierta.' },
  {
    match: /Active cash cut not found/i,
    message: () => 'No hay una caja abierta para cerrar.',
  },
  {
    match: /Invalid money amount: "(.*)"/i,
    message: (m) => `"${m[1] ?? ''}" no es un monto válido. Escribe por ejemplo 150 o 150.50.`,
  },
  {
    match: /Invalid quantity: "(.*)"/i,
    message: (m) => `"${m[1] ?? ''}" no es una cantidad válida. Escribe por ejemplo 2 o 1.250.`,
  },
  {
    match: /Quantity must be greater than zero|qtyMilli must be > 0/i,
    message: () => 'La cantidad debe ser mayor a cero.',
  },
  {
    match: /qtyDeltaMilli cannot be 0/i,
    message: () => 'La cantidad del ajuste debe ser mayor a cero.',
  },
  {
    match: /UNIQUE constraint failed: (?:products|presentations)\.barcode/i,
    message: () => 'Ese código de barras ya pertenece a otro producto.',
  },
  {
    match: /New PIN must be 4 to 8 digits/i,
    message: () => 'El PIN nuevo debe tener de 4 a 8 números.',
  },
  {
    match: /Failed to fetch|NetworkError|ECONNREFUSED/i,
    message: () => 'No hay conexión con la base de datos local. Reinicia el programa.',
  },
];

export function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const cleaned = raw.replace(ELECTRON_PREFIX, '').replace(ERROR_PREFIX, '').trim();

  for (const rule of RULES) {
    const m = cleaned.match(rule.match);
    if (m) return rule.message(m);
  }

  // Zod validation errors arrive as a JSON array of issues.
  if (cleaned.startsWith('[') && cleaned.includes('"code"')) {
    return 'Algún dato no es válido. Revisa los campos e intenta de nuevo.';
  }

  return cleaned || 'Algo salió mal. Intenta de nuevo.';
}
