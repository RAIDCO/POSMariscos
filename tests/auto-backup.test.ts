import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backupIfDue } from '../src/main/auto-backup';
import { createPosRuntime, type PosRuntime } from '../src/main/dispatcher';

const HOUR = 60 * 60_000;

describe('The copy of the day makes itself', () => {
  let dir: string;
  let backups: string;
  let runtime: PosRuntime;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mariscos-backup-'));
    backups = path.join(dir, 'backups');
    fs.mkdirSync(backups);
    runtime = createPosRuntime(path.join(dir, 'store.db'), backups);
  });
  afterEach(() => {
    runtime.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('makes one the first time, waits, and makes the next one the day after', () => {
    expect(backupIfDue(runtime, backups)).toBe(true);
    const copies = fs.readdirSync(backups);
    expect(copies).toHaveLength(1);
    expect(fs.statSync(path.join(backups, copies[0]!)).size).toBeGreaterThan(0);

    const madeAt = Date.parse(runtime.service.getHealthStatus().lastBackupAt!);
    expect(backupIfDue(runtime, backups, madeAt + 5 * HOUR)).toBe(false);
    expect(backupIfDue(runtime, backups, madeAt + 23 * HOUR)).toBe(true);
  });

  it('does not stop when the computer clock was once ahead', () => {
    backupIfDue(runtime, backups);
    const madeAt = Date.parse(runtime.service.getHealthStatus().lastBackupAt!);
    expect(backupIfDue(runtime, backups, madeAt - 400 * 24 * HOUR)).toBe(true);
  });

  it('keeps the thirty newest and never touches any other file', () => {
    for (let day = 10; day < 45; day++)
      fs.writeFileSync(path.join(backups, `mariscos-backup-2020-01-${day}.db`), 'old');
    fs.writeFileSync(path.join(backups, 'antes-de-actualizar-v2.db'), 'before an update');
    fs.writeFileSync(path.join(backups, 'mariscos-backup-notas.txt'), 'mine');
    backupIfDue(runtime, backups);

    const left = fs.readdirSync(backups);
    expect(left).toContain('antes-de-actualizar-v2.db');
    expect(left).toContain('mariscos-backup-notas.txt');
    const copies = left.filter((n) => n.startsWith('mariscos-backup-') && n.endsWith('.db'));
    expect(copies).toHaveLength(30);
    expect(copies).not.toContain('mariscos-backup-2020-01-10.db');
    expect(copies).toContain('mariscos-backup-2020-01-44.db');
  });
});
