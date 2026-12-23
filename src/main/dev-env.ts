import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

/** The only names the program takes from .env. The database address next to them is never read. */
const PUBLIC_NAMES = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'] as const;

function fillIn(values: Record<string, unknown>, target: Record<string, string | undefined>): void {
  for (const name of PUBLIC_NAMES) {
    const value = values[name];
    if (typeof value === 'string' && value.trim() && !target[name]) target[name] = value.trim();
  }
}

/** While developing, fills in the cloud address and public key so nobody has to type them again. */
export function loadPublicCloudEnv(
  root: string,
  target: Record<string, string | undefined> = process.env,
): void {
  const file = path.join(root, '.env');
  if (fs.existsSync(file)) fillIn(parseEnv(fs.readFileSync(file, 'utf8')), target);
}

/** The installed program has no .env; scripts/build-installer.mjs leaves the same two values here. */
export function loadInstalledCloudEnv(
  root: string,
  target: Record<string, string | undefined> = process.env,
): void {
  const file = path.join(root, 'dist-electron/cloud.json');
  if (!fs.existsSync(file)) return;
  fillIn(JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>, target);
}
