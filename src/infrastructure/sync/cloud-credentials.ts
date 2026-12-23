import type Database from 'better-sqlite3';
import type { CloudSyncStatusDto } from '../../application/types';

/**
 * Turns the cloud password into something safe to keep on disk. The desktop app injects one backed
 * by Windows (Electron safeStorage); the browser development mode has nothing better than plain text.
 */
export interface SecretCipher {
  encrypt(plain: string): Promise<string>;
  /** null when it was encrypted by another user or computer. */
  decrypt(stored: string): Promise<string | null>;
}

const PLAIN_PREFIX = 'plain:';

export const plainTextCipher: SecretCipher = {
  encrypt: (plain) => Promise.resolve(`${PLAIN_PREFIX}${plain}`),
  decrypt: (stored) =>
    Promise.resolve(stored.startsWith(PLAIN_PREFIX) ? stored.slice(PLAIN_PREFIX.length) : null),
};

/** Everything about the cloud that can be read without opening the password. */
export interface CloudSettings {
  supabaseUrl: string | null;
  supabaseKey: string | null;
  email: string | null;
  hasPassword: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;
}

export interface CloudCredentials extends CloudSettings {
  /** null when there is none, or when it was saved by another Windows user or computer. */
  password: string | null;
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
export function isCloudReady(creds: CloudSettings): boolean {
  return Boolean(creds.supabaseUrl && creds.supabaseKey && creds.email && creds.hasPassword);
}

function readSetting(db: Database.Database, key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row && row.value.trim() !== '' ? row.value.trim() : null;
}

export function readCloudSettings(db: Database.Database): CloudSettings {
  return {
    supabaseUrl: readSetting(db, 'supabase_url') ?? process.env['SUPABASE_URL'] ?? null,
    supabaseKey: readSetting(db, 'supabase_anon_key') ?? publicKeyFromEnv(),
    email: readSetting(db, 'supabase_email'),
    hasPassword: readSetting(db, 'supabase_password') !== null,
    lastSyncAt: readSetting(db, 'last_cloud_sync_at'),
    lastSyncError: readSetting(db, 'last_cloud_sync_error'),
  };
}

export async function readCloudCredentials(
  db: Database.Database,
  cipher: SecretCipher = plainTextCipher,
): Promise<CloudCredentials> {
  const settings = readCloudSettings(db);
  const stored = readSetting(db, 'supabase_password');
  return { ...settings, password: stored ? await cipher.decrypt(stored) : null };
}

export function getCloudSyncStatusDto(db: Database.Database): CloudSyncStatusDto {
  const creds = readCloudSettings(db);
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
    /** Already encrypted. */
    storedPassword?: string | null | undefined;
  },
  nowIso: string,
): CloudSyncStatusDto {
  const url = input.supabaseUrl ? input.supabaseUrl.trim().replace(/\/+$/, '') : '';
  setSetting(db, 'supabase_url', url, nowIso);
  if (input.supabaseKey !== null) {
    setSetting(db, 'supabase_anon_key', input.supabaseKey.trim(), nowIso);
  }
  if (input.email !== undefined) {
    setSetting(db, 'supabase_email', input.email?.trim() ?? '', nowIso);
  }
  if (input.storedPassword) {
    setSetting(db, 'supabase_password', input.storedPassword, nowIso);
  }
  if (!url) {
    // Disconnecting leaves no login behind.
    setSetting(db, 'supabase_email', '', nowIso);
    setSetting(db, 'supabase_password', '', nowIso);
  }
  setSetting(db, 'last_cloud_sync_error', '', nowIso);
  return getCloudSyncStatusDto(db);
}
