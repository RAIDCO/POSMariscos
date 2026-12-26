// Makes "release/Instalar Atlantico.exe". Run it with: npm run installer
import { build } from 'electron-builder';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseEnv } from 'node:util';
import config from '../electron-builder.mjs';

const root = path.resolve(import.meta.dirname, '..');

/** The address and the public key travel inside, so in the shop only the account is typed. */
function writePublicCloudValues() {
  const target = path.join(root, 'dist-electron/cloud.json');
  fs.rmSync(target, { force: true });
  const file = path.join(root, '.env');
  const env = fs.existsSync(file) ? parseEnv(fs.readFileSync(file, 'utf8')) : {};
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  // Only a key that is public by design may leave this computer.
  if (!url || !key?.startsWith('sb_publishable_')) {
    console.log('Sin nube incluida: la dirección y la llave se escriben en Ajustes.');
    return;
  }
  fs.writeFileSync(target, JSON.stringify({ SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key }));
}

writePublicCloudValues();

// Built outside the project, because OneDrive would try to upload hundreds of loose files.
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mariscos-installer-'));
try {
  const files = await build({
    projectDir: root,
    publish: 'never',
    config: { ...config, directories: { output: work, buildResources: 'build' } },
  });
  const installer = files.find((file) => file.endsWith('.exe'));
  if (!installer) throw new Error('No se creó el instalador.');
  const release = path.join(root, 'release');
  fs.mkdirSync(release, { recursive: true });
  const target = path.join(release, path.basename(installer));
  fs.copyFileSync(installer, target);
  console.log(`Listo: ${target} (${Math.round(fs.statSync(target).size / 1e6)} MB)`);
} finally {
  if (process.env.KEEP_UNPACKED) console.log(`Sin borrar: ${work}`);
  else fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
