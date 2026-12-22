import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

/** The only names the program takes from .env. The database address next to them is never read. */
const PUBLIC_NAMES = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'] as const;

/** While developing, fills in the cloud address and public key so nobody has to type them again. */
export function loadPublicCloudEnv(
  root: string,
  target: Record<string, string | undefined> = process.env,
): void {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return;
  const values = parseEnv(fs.readFileSync(file, 'utf8'));
  for (const name of PUBLIC_NAMES) {
    const value = values[name]?.trim();
    if (value && !target[name]) target[name] = value;
  }
}
