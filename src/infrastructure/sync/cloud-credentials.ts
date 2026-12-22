import type Database from 'better-sqlite3';
import type { CloudSyncStatusDto } from '../../application/types';

/**
 * Turns the cloud password into something safe to keep on disk. The desktop app injects one backed
 * by Windows (Electron safeStorage); the browser development mode has nothing better than plain text.
 */
export interface SecretCipher {
  encrypt(plain: string): string;
  /** null when it was encrypted by another user or computer. */
  decrypt(stored: string): string | null;
}

const PLAIN_PREFIX = 'plain:';

export const plainTextCipher: SecretCipher = {
  encrypt: (plain) => `${PLAIN_PREFIX}${plain}`,
  decrypt: (stored) => (stored.startsWith(PLAIN_PREFIX) ? stored.slice(PLAIN_PREFIX.length) : null),
};

export interface CloudCredentials {
  supabaseUrl: string | null;
  supabaseKey: string | null;
  email: string | null;
  /** null when there is none, or when it was saved by another Windows user or computer. */
  password: string | null;
  hasPassword: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;
}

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

/** Secret keys skip every permission rule in Supabase, so they must never live in a shop computer. */
export function isServiceRoleKey(key: string): boolean {
  const trimmed = key.trim();
  if (trimmed.startsWith('sb_secret_')) return true;
  const body = trimmed.split('.')[1];
  if (!body) return false;
  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { role?: string };
    return claims.role === 'service_role';
  } catch {
    return false;
  }
}

export function setSetting(db: Database.Database, key: string, value: string, nowIso: string): void {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, value, nowIso);
}

export function setLastSyncResult(
  db: Database.Database,
  result: { error: string } | { syncedAt: string },
  nowIso: string,
): void {
  if ('error' in result) {
    setSetting(db, 'last_cloud_sync_error', result.error, nowIso);
    return;
  }
  setSetting(db, 'last_cloud_sync_at', result.syncedAt, nowIso);
  setSetting(db, 'last_cloud_sync_error', '', nowIso);
}

function publicKeyFromEnv(): string | null {
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  return key && !isServiceRoleKey(key) ? key : null;
}

/** The cloud answers nobody without the store account, so an address and a key are not enough. */
export function isCloudReady(creds: CloudCredentials): boolean {
  return Boolean(creds.supabaseUrl && creds.supabaseKey && creds.email && creds.hasPassword);
}

export function readCloudCredentials(
  db: Database.Database,
  cipher: SecretCipher = plainTextCipher,
): CloudCredentials {
  const get = (key: string): string | null => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row && row.value.trim() !== '' ? row.value.trim() : null;
  };
  const storedPassword = get('supabase_password');
  return {
    supabaseUrl: get('supabase_url') ?? process.env['SUPABASE_URL'] ?? null,
    supabaseKey: get('supabase_anon_key') ?? publicKeyFromEnv(),
    email: get('supabase_email'),
    password: storedPassword ? cipher.decrypt(storedPassword) : null,
    hasPassword: storedPassword !== null,
    lastSyncAt: get('last_cloud_sync_at'),
    lastSyncError: get('last_cloud_sync_error'),
  };
}

export function getCloudSyncStatusDto(db: Database.Database): CloudSyncStatusDto {
  const creds = readCloudCredentials(db);
  const configured = isCloudReady(creds);
  return {
    configured,
    mode: configured ? 'supabase_live' : 'not_configured',
    supabaseUrl: creds.supabaseUrl,
    maskedApiKey: maskSecretKey(creds.supabaseKey),
    email: creds.email,
    lastSyncAt: creds.lastSyncAt,
    lastSyncError: creds.lastSyncError,
  };
}

export function saveCloudCredentials(
  db: Database.Database,
  input: {
    supabaseUrl: string | null;
    supabaseKey: string | null;
    email?: string | null | undefined;
    password?: string | null | undefined;
  },
  nowIso: string,
  cipher: SecretCipher = plainTextCipher,
): CloudSyncStatusDto {
  if (input.supabaseKey && isServiceRoleKey(input.supabaseKey)) {
    throw new Error('Secret Supabase key is not allowed');
  }
  const url = input.supabaseUrl ? input.supabaseUrl.trim().replace(/\/+$/, '') : '';
  setSetting(db, 'supabase_url', url, nowIso);
  if (input.supabaseKey !== null) {
    setSetting(db, 'supabase_anon_key', input.supabaseKey.trim(), nowIso);
  }
  if (input.email !== undefined) {
    setSetting(db, 'supabase_email', input.email?.trim() ?? '', nowIso);
  }
  if (input.password) {
    setSetting(db, 'supabase_password', cipher.encrypt(input.password), nowIso);
  }
  if (!url) {
    // Disconnecting leaves no login behind.
    setSetting(db, 'supabase_email', '', nowIso);
    setSetting(db, 'supabase_password', '', nowIso);
  }
  setSetting(db, 'last_cloud_sync_error', '', nowIso);
  return getCloudSyncStatusDto(db);
}
