import type Database from 'better-sqlite3';
import type {
  CloudConnectionTestResultDto,
  CloudSyncStatusDto,
} from '../../application/types';

export interface SupabaseSyncRow {
  id: number;
  table_name: string;
  record_id: string;
  op: string;
  payload: string;
}

export type FetchLike = typeof fetch;

/**
 * Masks any secret token so that no raw credential ever enters logs, audit_log,
 * or the renderer process (enforces INV-14).
 */
export function maskSecretKey(rawKey: string | null | undefined): string | null {
  if (!rawKey || rawKey.trim().length === 0) return null;
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function readCloudSyncCredentials(db: Database.Database): {
  supabaseUrl: string | null;
  supabaseKey: string | null;
  lastSyncAt: string | null;
  lastSyncError: string | null;
} {
  const getVal = (key: string): string | null => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row && row.value.trim() !== '' ? row.value.trim() : null;
  };

  return {
    supabaseUrl: getVal('supabase_url') ?? process.env['SUPABASE_URL'] ?? null,
    supabaseKey: getVal('supabase_anon_key') ?? process.env['SUPABASE_ANON_KEY'] ?? null,
    lastSyncAt: getVal('last_cloud_sync_at'),
    lastSyncError: getVal('last_cloud_sync_error'),
  };
}

export function getCloudSyncStatusDto(db: Database.Database): CloudSyncStatusDto {
  const creds = readCloudSyncCredentials(db);
  const configured = Boolean(creds.supabaseUrl && creds.supabaseKey);
  return {
    configured,
    mode: configured ? 'supabase_live' : 'local_replica',
    supabaseUrl: creds.supabaseUrl,
    maskedApiKey: maskSecretKey(creds.supabaseKey),
    lastSyncAt: creds.lastSyncAt,
    lastSyncError: creds.lastSyncError,
  };
}

export function saveCloudSyncCredentials(
  db: Database.Database,
  supabaseUrl: string | null,
  supabaseKey: string | null,
  nowIso: string,
): CloudSyncStatusDto {
  const upsertSetting = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);

  const normalizedUrl = supabaseUrl ? supabaseUrl.trim().replace(/\/+$/, '') : '';
  upsertSetting.run('supabase_url', normalizedUrl, nowIso);

  if (supabaseKey !== null) {
    upsertSetting.run('supabase_anon_key', supabaseKey.trim(), nowIso);
  }
  upsertSetting.run('last_cloud_sync_error', '', nowIso);

  return getCloudSyncStatusDto(db);
}

export async function testSupabaseConnection(
  db: Database.Database,
  fetchFn: FetchLike = fetch,
): Promise<CloudConnectionTestResultDto> {
  const creds = readCloudSyncCredentials(db);
  if (!creds.supabaseUrl || !creds.supabaseKey) {
    return {
      ok: true,
      mode: 'local_replica',
      latencyMs: 0,
      message:
        'Modo Réplica Local activo. Cuando tengas tu proyecto Supabase, pega el URL y API Key aquí.',
    };
  }

  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const endpoint = `${creds.supabaseUrl}/rest/v1/pos_cloud_events?select=record_id&limit=1`;
    const res = await fetchFn(endpoint, {
      method: 'GET',
      headers: {
        apikey: creds.supabaseKey,
        Authorization: `Bearer ${creds.supabaseKey}`,
      },
      signal: controller.signal,
    });
    const latencyMs = Math.max(1, Date.now() - start);

    if (!res.ok) {
      return {
        ok: false,
        mode: 'supabase_live',
        latencyMs,
        message: `Supabase respondió HTTP ${res.status}. Verifica haber ejecutado docs/SUPABASE-SCHEMA.sql.`,
      };
    }

    return {
      ok: true,
      mode: 'supabase_live',
      latencyMs,
      message: `Conectado a Supabase correctamente (${latencyMs} ms). Tabla pos_cloud_events lista.`,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - start);
    const reason = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      mode: 'supabase_live',
      latencyMs,
      message: `Sin conexión a Supabase (${reason}). El POS sigue operando 100% offline.`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function pushRowsToSupabase(
  supabaseUrl: string,
  supabaseKey: string,
  terminalId: string,
  rows: SupabaseSyncRow[],
  nowIso: string,
  fetchFn: FetchLike = fetch,
): Promise<{ ok: boolean; error?: string }> {
  if (rows.length === 0) return { ok: true };

  const body = rows.map((r) => {
    let parsedPayload: unknown = {};
    try {
      parsedPayload = JSON.parse(r.payload);
    } catch {
      parsedPayload = { raw: r.payload };
    }
    return {
      table_name: r.table_name,
      record_id: r.record_id,
      terminal_id: terminalId,
      op: r.op,
      payload: parsedPayload,
      updated_at: nowIso,
    };
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const endpoint = `${supabaseUrl}/rest/v1/pos_cloud_events?on_conflict=table_name,record_id`;
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: credsHeaderSafe(supabaseKey),
        Authorization: `Bearer ${credsHeaderSafe(supabaseKey)}`,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status} al sincronizar lote con Supabase` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timeout);
  }
}

function credsHeaderSafe(key: string): string {
  return key.trim();
}

