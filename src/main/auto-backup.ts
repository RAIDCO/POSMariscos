import fs from 'node:fs';
import path from 'node:path';
import type { PosRuntime } from './dispatcher';

const HOUR_MS = 60 * 60_000;
/** A little less than a day, so opening the shop ten minutes earlier still makes today's copy. */
const DUE_AFTER_MS = 20 * HOUR_MS;
/** The start is for the person who is waiting to sell; the copy can wait a moment. */
const FIRST_CHECK_MS = 15_000;
const KEEP = 30;
const COPY_NAME = /^mariscos-backup-.*\.db$/;

/** Makes the copy of the day when it is missing, and leaves only the newest ones. */
export function backupIfDue(
  runtime: Pick<PosRuntime, 'service'>,
  backupDir: string,
  nowMs: number = Date.now(),
): boolean {
  const last = runtime.service.getHealthStatus().lastBackupAt;
  // In either direction: a clock that was set wrong must not stop the copies.
  if (last && Math.abs(nowMs - Date.parse(last)) < DUE_AFTER_MS) return false;

  runtime.service.createBackup();
  // The date is in the name, so sorting by name is sorting by age.
  const copies = fs.readdirSync(backupDir).filter((name) => COPY_NAME.test(name));
  for (const old of copies.sort().reverse().slice(KEEP)) fs.rmSync(path.join(backupDir, old));
  return true;
}

/** Nobody has to remember the backups: one a day while the program is used. */
export function startAutoBackup(
  runtime: Pick<PosRuntime, 'service'>,
  backupDir: string,
): () => void {
  const check = () => {
    try {
      backupIfDue(runtime, backupDir);
    } catch (err) {
      console.error('Auto backup failed:', err instanceof Error ? err.message : String(err));
    }
  };
  const first = setTimeout(check, FIRST_CHECK_MS);
  const timer = setInterval(check, HOUR_MS);
  first.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
