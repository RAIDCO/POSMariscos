import type Database from 'better-sqlite3';
import type { PrinterConfigDto } from '../application/hardware-types';
import { configurePrinterSchema } from './rpc-schemas';

export function loadSavedPrinterConfig(db: Database.Database): PrinterConfigDto | null {
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('printer_config') as
      { value: string } | undefined;
    if (!row) return null;
    return configurePrinterSchema.parse(JSON.parse(row.value));
  } catch {
    return null;
  }
}

export function savePrinterConfig(db: Database.Database, config: PrinterConfigDto): void {
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES ('printer_config', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(JSON.stringify(config), nowIso);
}
