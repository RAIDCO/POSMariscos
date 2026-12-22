import type { CloudCredentials } from './cloud-credentials';

export type FetchLike = typeof fetch;

export interface CloudEvent {
  table_name: string;
  record_id: string;
  terminal_id: string;
  op: 'UPSERT' | 'DELETE';
  payload: Record<string, unknown>;
  updated_at: string;
}

type CloudResult = { ok: true } | { ok: false; error: string };

interface CloudSession {
  token: string;
  expiresAtMs: number;
}

const EVENTS_PATH = '/rest/v1/pos_cloud_events';
const REQUEST_TIMEOUT_MS = 15_000;
const sessions = new Map<string, CloudSession>();

const sessionKey = (creds: CloudCredentials) => `${creds.supabaseUrl}|${creds.email}`;

/** Forget the login, for example after changing the password. */
export function forgetCloudSession(creds: CloudCredentials): void {
  sessions.delete(sessionKey(creds));
}

function networkError(err: unknown): string {
  const reason = err instanceof Error ? err.message : String(err);
  return `No se pudo llegar a la nube (${reason}). Se vuelve a intentar solo.`;
}

function explainStatus(status: number): string {
  if (status === 401) return 'Supabase rechazó la clave o la cuenta (HTTP 401). Revisa los datos de conexión.';
  if (status === 403) return 'Esta cuenta no tiene permiso en la tienda (HTTP 403). Agrégala a store_members.';
  if (status === 404) return 'Faltan las tablas en Supabase (HTTP 404). Ejecuta npm run cloud:push.';
  return `Supabase respondió con error (HTTP ${status}).`;
}

async function request(url: string, init: RequestInit, fetchFn: FetchLike): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

/** Headers for the data API, signing in first when an account is saved. */
async function authHeaders(
  creds: CloudCredentials,
  fetchFn: FetchLike,
): Promise<{ ok: true; headers: Record<string, string> } | { ok: false; error: string }> {
  const apikey = creds.supabaseKey ?? '';
  if (!creds.email || !creds.password) {
    // Only legacy keys are JWTs; sending a publishable key as a bearer token is rejected.
    const bearer = apikey.startsWith('sb_') ? {} : { Authorization: `Bearer ${apikey}` };
    return { ok: true, headers: { apikey, ...bearer } };
  }

  const key = sessionKey(creds);
  const cached = sessions.get(key);
  if (cached && cached.expiresAtMs > Date.now()) {
    return { ok: true, headers: { apikey, Authorization: `Bearer ${cached.token}` } };
  }

  const res = await request(
    `${creds.supabaseUrl}/auth/v1/token?grant_type=password`,
    {
      method: 'POST',
      headers: { apikey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: creds.email, password: creds.password }),
    },
    fetchFn,
  );
  if (res.status === 400) return { ok: false, error: 'El correo o la contraseña de la nube no son correctos.' };
  if (!res.ok) return { ok: false, error: explainStatus(res.status) };

  const body = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!body.access_token) return { ok: false, error: 'Supabase no devolvió una sesión válida.' };
  sessions.set(key, {
    token: body.access_token,
    expiresAtMs: Date.now() + ((body.expires_in ?? 3600) - 60) * 1000,
  });
  return { ok: true, headers: { apikey, Authorization: `Bearer ${body.access_token}` } };
}

async function callEvents(
  creds: CloudCredentials,
  query: string,
  init: { method: 'GET' | 'POST'; headers?: Record<string, string>; body?: string },
  fetchFn: FetchLike,
): Promise<CloudResult> {
  try {
    const auth = await authHeaders(creds, fetchFn);
    if (!auth.ok) return auth;
    const res = await request(
      `${creds.supabaseUrl}${EVENTS_PATH}?${query}`,
      { ...init, headers: { ...auth.headers, ...init.headers } },
      fetchFn,
    );
    if (res.ok) return { ok: true };
    if (res.status === 401) forgetCloudSession(creds);
    return { ok: false, error: explainStatus(res.status) };
  } catch (err) {
    return { ok: false, error: networkError(err) };
  }
}

/** Checks address, key, account and tables in one go, without writing anything. */
export function checkCloud(creds: CloudCredentials, fetchFn: FetchLike): Promise<CloudResult> {
  return callEvents(creds, 'select=record_id&limit=1', { method: 'GET' }, fetchFn);
}

/** Repeating the same events is harmless: each record keeps a single, latest row. */
export function pushEvents(
  creds: CloudCredentials,
  events: readonly CloudEvent[],
  fetchFn: FetchLike,
): Promise<CloudResult> {
  return callEvents(
    creds,
    'on_conflict=table_name,record_id',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(events),
    },
    fetchFn,
  );
}
