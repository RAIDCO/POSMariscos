/** All dates are stored in UTC and shown in the store's time zone (America/Mexico_City). */
const TZ = 'America/Mexico_City';

function safeDate(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatTime(iso: string): string {
  const d = safeDate(iso);
  return d
    ? d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', timeZone: TZ })
    : iso;
}

export function formatDate(iso: string): string {
  const d = safeDate(iso);
  return d
    ? d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: TZ })
    : iso;
}

export function formatDateTime(iso: string): string {
  const d = safeDate(iso);
  return d
    ? d.toLocaleString('es-MX', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: TZ,
      })
    : iso;
}

/** Plain calendar dates ("2026-11-05") are not instants; format them without shifting days. */
export function formatCalendarDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return ymd;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return d.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** "a las 08:02" today, otherwise "el 17 oct, 08:02" — so a cut left open for days is obvious. */
export function formatWhen(iso: string, nowMs: number = Date.now()): string {
  const d = safeDate(iso);
  if (!d) return iso;
  const day = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: TZ });
  return day(d) === day(new Date(nowMs)) ? `a las ${formatTime(iso)}` : `el ${formatDateTime(iso)}`;
}

/** Splits "2026-11-05" into parts for a calendar-style date block. */
export function calendarParts(ymd: string): { day: string; weekday: string; month: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  const opts = { timeZone: 'UTC' } as const;
  return {
    day: String(Number(m[3])),
    weekday: d.toLocaleDateString('es-MX', { ...opts, weekday: 'short' }),
    month: d.toLocaleDateString('es-MX', { ...opts, month: 'short' }),
  };
}
