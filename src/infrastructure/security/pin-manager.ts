import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type Database from 'better-sqlite3';
import type { ClockPort, PinPort, PinVerificationResult } from '../../application/ports';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

export class SqlitePinManager implements PinPort {
  constructor(
    private readonly db: Database.Database,
    private readonly clock: ClockPort,
    defaultPin = '1234',
  ) {
    this.ensureDefaultPin(defaultPin);
  }

  private getSetting(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row ? row.value : null;
  }

  private setSetting(key: string, value: string): void {
    const nowIso = this.clock.nowIso();
    this.db
      .prepare(
        `INSERT INTO settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(key, value, nowIso);
  }

  private hashPin(pin: string, saltHex: string): string {
    const derived = scryptSync(pin, Buffer.from(saltHex, 'hex'), 32, { N: 16384, r: 8, p: 1 });
    return derived.toString('hex');
  }

  private ensureDefaultPin(defaultPin: string): void {
    const existing = this.getSetting('manager_pin_hash');
    if (existing) return;
    const saltHex = randomBytes(16).toString('hex');
    const hashHex = this.hashPin(defaultPin, saltHex);
    this.setSetting('manager_pin_salt', saltHex);
    this.setSetting('manager_pin_hash', hashHex);
    this.setSetting('manager_pin_failed_attempts', '0');
    this.setSetting('manager_pin_locked_until_ms', '0');
  }

  verifyPin(pin: string): PinVerificationResult {
    const nowMs = this.clock.nowMs();
    const lockedUntilMs = Number(this.getSetting('manager_pin_locked_until_ms') ?? '0');

    if (lockedUntilMs > nowMs) {
      return {
        ok: false,
        lockedUntilIso: new Date(lockedUntilMs).toISOString(),
        remainingAttempts: 0,
      };
    }

    const saltHex = this.getSetting('manager_pin_salt');
    const expectedHashHex = this.getSetting('manager_pin_hash');
    if (!saltHex || !expectedHashHex) {
      return { ok: false, remainingAttempts: 0 };
    }

    const candidateHashHex = this.hashPin(pin, saltHex);
    const expectedBuf = Buffer.from(expectedHashHex, 'hex');
    const candidateBuf = Buffer.from(candidateHashHex, 'hex');

    const matches =
      expectedBuf.length === candidateBuf.length && timingSafeEqual(expectedBuf, candidateBuf);

    if (matches) {
      this.setSetting('manager_pin_failed_attempts', '0');
      this.setSetting('manager_pin_locked_until_ms', '0');
      return { ok: true, remainingAttempts: MAX_ATTEMPTS };
    }

    const currentFailed = Number(this.getSetting('manager_pin_failed_attempts') ?? '0') + 1;
    if (currentFailed >= MAX_ATTEMPTS) {
      const unlockAt = nowMs + LOCKOUT_MS;
      this.setSetting('manager_pin_failed_attempts', '0');
      this.setSetting('manager_pin_locked_until_ms', String(unlockAt));
      return {
        ok: false,
        lockedUntilIso: new Date(unlockAt).toISOString(),
        remainingAttempts: 0,
      };
    }

    this.setSetting('manager_pin_failed_attempts', String(currentFailed));
    return {
      ok: false,
      remainingAttempts: MAX_ATTEMPTS - currentFailed,
    };
  }

  changePin(currentPin: string, newPin: string): boolean {
    if (!/^\d{4,8}$/.test(newPin)) {
      throw new Error('New PIN must be 4 to 8 digits');
    }
    const check = this.verifyPin(currentPin);
    if (!check.ok) return false;
    const saltHex = randomBytes(16).toString('hex');
    const hashHex = this.hashPin(newPin, saltHex);
    this.setSetting('manager_pin_salt', saltHex);
    this.setSetting('manager_pin_hash', hashHex);
    return true;
  }
}

