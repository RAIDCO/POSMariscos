import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  syncPendingOutboxWithCloud,
  testCloudConnection,
} from '../src/infrastructure/db/repos/cloud-sync-repo';
import { maskSecretKey } from '../src/infrastructure/sync/cloud-credentials';
import { loadInstalledCloudEnv, loadPublicCloudEnv } from '../src/main/dev-env';
import { connectedStore, LEGACY_KEY, URL_A } from './cloud-helpers';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('Cloud account (INV-14: secrets stay out of the screens and the log)', () => {
  it('signs in with the store account and uses that session, only signing in once', async () => {
    const s = connectedStore();
    await s.configure({ supabaseAnonKey: 'sb_publishable_abc123456', email: 'caja@tienda.mx', password: 'clave' });
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const cloud: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
      return url.includes('/auth/v1/token')
        ? new Response(JSON.stringify({ access_token: 'jwt-de-caja', expires_in: 3600 }), { status: 200 })
        : new Response('[]', { status: 200 });
    };
    expect((await testCloudConnection(s.ctx, cloud)).ok).toBe(true);
    await syncPendingOutboxWithCloud(s.ctx, s.clock.nowIso(), cloud);
    expect(calls.filter((c) => c.url.includes('/auth/'))).toHaveLength(1);
    const data = calls.filter((c) => c.url.includes('/rest/'));
    for (const call of data) {
      expect(call.headers).toMatchObject({ apikey: 'sb_publishable_abc123456', Authorization: 'Bearer jwt-de-caja' });
    }
  });

  it('explains a wrong password, a missing permission and missing tables in plain words', async () => {
    const s = connectedStore();
    await s.configure({ email: 'otra@tienda.mx', password: 'mala' });
    const answer = (status: number): typeof fetch => async (input) =>
      String(input).includes('/auth/') && status !== 400
        ? new Response(JSON.stringify({ access_token: 'x' }))
        : new Response('{}', { status });
    expect((await testCloudConnection(s.ctx, answer(400))).message).toContain('contraseña');
    expect((await testCloudConnection(s.ctx, answer(403))).message).toContain('permiso');
    expect((await testCloudConnection(s.ctx, answer(404))).message).toContain('cloud:push');
  });

  it('takes only the public values from .env, and is not connected until there is an account', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-env-'));
    fs.writeFileSync(
      path.join(dir, '.env'),
      "SUPABASE_DB_URL='postgresql://u:p#w@h:5432/postgres'\nSUPABASE_URL=https://x.supabase.co\nSUPABASE_PUBLISHABLE_KEY=sb_publishable_1\n",
    );
    const env: Record<string, string | undefined> = {};
    loadPublicCloudEnv(dir, env);
    fs.rmSync(dir, { recursive: true });
    expect(env).toEqual({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_1' });

    vi.stubEnv('SUPABASE_URL', env['SUPABASE_URL']);
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', env['SUPABASE_PUBLISHABLE_KEY']);
    const s = connectedStore();
    const status = () => s.service.getHealthStatus().cloudSync;
    expect(status()).toMatchObject({ configured: false, supabaseUrl: 'https://x.supabase.co' });
    await s.configure({ supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: null });
    expect(status()?.configured).toBe(true);
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'sb_secret_abc');
    expect(status()?.configured).toBe(false);
  });

  it('takes the same public values from inside the installed program, and nothing else', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-installed-'));
    const env: Record<string, string | undefined> = {};
    loadInstalledCloudEnv(dir, env);
    expect(env).toEqual({});
    fs.mkdirSync(path.join(dir, 'dist-electron'));
    fs.writeFileSync(
      path.join(dir, 'dist-electron/cloud.json'),
      JSON.stringify({ SUPABASE_URL: URL_A, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_1', SUPABASE_DB_URL: 'postgresql://x' }),
    );
    loadInstalledCloudEnv(dir, env);
    fs.rmSync(dir, { recursive: true });
    expect(env).toEqual({ SUPABASE_URL: URL_A, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_1' });
  });

  it('asks for the password again when this computer cannot read it, instead of uploading as nobody', async () => {
    const s = connectedStore();
    await s.configure();
    const ctx = { ...s.ctx, cipher: { encrypt: async (p: string) => p, decrypt: async () => null } };
    const cloud = vi.fn<typeof fetch>();
    expect((await testCloudConnection(ctx, cloud)).message).toContain('Escríbela otra vez');
    expect(cloud).not.toHaveBeenCalled();
  });

  it('leaves no login behind when it is disconnected', async () => {
    const s = connectedStore();
    await s.configure();
    expect((await s.configure({ supabaseUrl: null })).configured).toBe(false);
    const left = s.db.prepare(`SELECT value FROM settings WHERE key IN ('supabase_password', 'supabase_email')`);
    expect(left.all()).toEqual([{ value: '' }, { value: '' }]);
  });

  it('refuses secret keys, old and new format', async () => {
    const s = connectedStore();
    const claims = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
    for (const key of ['sb_secret_abcdef', `eyJhbGciOiJIUzI1NiJ9.${claims}.firma`]) {
      await expect(s.configure({ supabaseAnonKey: key })).rejects.toThrow('not allowed');
    }
    expect(s.service.getHealthStatus().cloudSync?.configured).toBe(false);
  });

  it('masks the key and never shows the password or writes it to the log', async () => {
    const s = connectedStore();
    expect(maskSecretKey(LEGACY_KEY)).toBe('eyJh••••5678');
    const status = await s.configure({ supabaseUrl: `${URL_A}/`, email: 'caja@tienda.mx', password: 'clave-larga' });
    expect(status).toMatchObject({ configured: true, supabaseUrl: URL_A, maskedApiKey: 'eyJh••••5678', email: 'caja@tienda.mx' });
    const visible = JSON.stringify([status, s.service.listAuditLogs(), s.service.getHealthStatus()]);
    expect(visible).not.toContain(LEGACY_KEY);
    expect(visible).not.toContain('clave-larga');
  });

  it('protects the saved password with the cipher it was given', async () => {
    const s = connectedStore();
    const cipher = {
      encrypt: async (p: string) => `enc:${p.split('').reverse().join('')}`,
      decrypt: async () => null,
    };
    const { configureCloudSync } = await import('../src/infrastructure/db/repos/cloud-sync-repo');
    await configureCloudSync(
      { ...s.ctx, cipher },
      { supabaseUrl: URL_A, supabaseAnonKey: LEGACY_KEY, email: 'a@b.mx', password: 'abc', workerId: s.worker.id },
      s.clock.nowIso(),
    );
    const row = s.db.prepare(`SELECT value FROM settings WHERE key = 'supabase_password'`).get();
    expect(row).toEqual({ value: 'enc:cba' });
  });
});
