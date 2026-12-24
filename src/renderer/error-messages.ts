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
  {
    match: /Invalid manager PIN/i,
    message: () => 'PIN incorrecto. Pide al encargado que lo escriba.',
  },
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
    match: /Insufficient stock(?: of "(.*)")?: requested (\d+), available (\d+)/i,
    message: (m) =>
      `No alcanza ${m[1] ?? 'lo que hay'}: se pidieron ${formatMilli(m[2] ?? '')} y hay ${formatMilli(m[3] ?? '')}. Baja la cantidad, registra la compra o corrige lo que hay.`,
  },
  {
    match: /Product has no price: (.*)/i,
    message: (m) => `${m[1] ?? 'Un producto'} todavía no tiene precio. Pónselo antes de cobrar.`,
  },
  {
    match: /Product already has a price|Product was already counted/i,
    message: () => 'Alguien ya lo hizo hace un momento. Vuelve a tocar el producto.',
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
    message: () => 'No debe tanto. Revisa la cantidad.',
  },
  {
    match: /already an open cash cut/i,
    message: () => 'Ya hay una caja abierta.',
  },
  {
    match: /Active cash cut not found/i,
    message: () => 'La caja está cerrada. Ábrela primero en Caja.',
  },
  {
    match: /Cash movement exceeds drawer cash/i,
    message: () => 'No hay tanto dinero en la caja.',
  },
  {
    match: /Fridge name already exists/i,
    message: () => 'Ya hay un refri con ese nombre.',
  },
  {
    match: /At least one worker must remain/i,
    message: () => 'Tiene que quedar al menos una persona para vender.',
  },
  {
    match: /Worker still has products in the open account/i,
    message: () => 'Esa persona tiene productos en su cuenta. Cóbrala o vacíala primero.',
  },
  {
    match: /There is no sample data to clear/i,
    message: () => 'Ya no hay datos de ejemplo que borrar.',
  },
  {
    match: /Secret Supabase key is not allowed/i,
    message: () =>
      'Esa es la llave secreta y abre toda la base de datos. Usa la que dice publishable (o anon).',
  },
  {
    match: /Sale is already voided/i,
    message: () => 'Esa venta ya estaba cancelada.',
  },
  {
    match: /Nothing to undo/i,
    message: () => 'Eso ya no se puede deshacer. Vuelve a agregar el producto.',
  },
  {
    match: /No printer configured|printer disconnected/i,
    message: () => 'No hay impresora. Se elige en Ajustes, Instalación.',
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
  // Last, for whatever has no message of its own: never raw English at the counter.
  {
    match: /not found/i,
    message: () => 'Eso ya no está. Sal de esta pantalla y vuelve a entrar.',
  },
  {
    match: /must be|must have|must contain|cannot be|Only a count can/i,
    message: () => 'Algún dato no es válido. Revisa los campos e intenta de nuevo.',
  },
  {
    match: /SQLITE|constraint failed|database/i,
    message: () => 'No se pudo guardar. Intenta de nuevo; si sigue igual, reinicia el programa.',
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
