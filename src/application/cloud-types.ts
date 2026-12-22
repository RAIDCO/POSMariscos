export type CloudMode = 'supabase_live' | 'not_configured';

export interface CloudSyncStatusDto {
  configured: boolean;
  mode: CloudMode;
  supabaseUrl: string | null;
  maskedApiKey: string | null;
  /** Account this computer signs in with. The password never leaves the main process. */
  email: string | null;
  lastSyncAt: string | null;
  lastSyncError: string | null;
}

export interface SyncResultDto {
  syncedCount: number;
  mode: CloudMode;
  /** Present when the cloud push failed; rows stay pending and are retried next time. */
  error?: string | undefined;
}

export interface CloudConnectionTestResultDto {
  ok: boolean;
  mode: CloudMode;
  latencyMs: number;
  message: string;
}

export interface ConfigureCloudSyncInput {
  supabaseUrl: string | null;
  /** null keeps the saved key. */
  supabaseAnonKey: string | null;
  email?: string | null | undefined;
  /** null or omitted keeps the saved password. */
  password?: string | null | undefined;
  workerId: string;
  pin: string;
}
