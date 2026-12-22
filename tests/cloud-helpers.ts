import { createStore } from './helpers';

export const URL_A = 'https://tienda-a.supabase.co';
export const LEGACY_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.anonKey5678';

export interface SentRequest {
  url: string;
  headers: Record<string, string>;
  body: { table_name: string; record_id: string; op: string; payload: Record<string, unknown> }[];
}

export function connectedStore() {
  const store = createStore();
  const configure = (extra: Record<string, unknown> = {}) =>
    store.service.configureCloudSync({
      supabaseUrl: URL_A,
      supabaseAnonKey: LEGACY_KEY,
      email: 'caja@tienda.mx',
      password: 'clave',
      workerId: store.worker.id,
      pin: '1234',
      ...extra,
    });
  const pendingOf = (recordId: string) =>
    (
      store.db
        .prepare(`SELECT COUNT(DISTINCT record_id) AS c FROM sync_outbox WHERE record_id = ? AND status = 'pending'`)
        .get(recordId) as { c: number }
    ).c;
  return { ...store, configure, pendingOf, pending: () => store.service.getHealthStatus().pendingOutboxCount };
}

/** Accepts everything and remembers what it was sent. */
export function recordingFetch(onSend?: () => void) {
  const sent: SentRequest[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    if (String(input).includes('/auth/v1/token')) return Response.json({ access_token: 'jwt', expires_in: 3600 });
    sent.push({
      url: String(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? (JSON.parse(String(init.body)) as SentRequest['body']) : [],
    });
    onSend?.();
    return new Response(null, { status: 201 });
  };
  return { sent, fetchFn };
}
