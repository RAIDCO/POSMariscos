import { build } from 'esbuild';

await build({
  entryPoints: ['src/main/main.ts'],
  outfile: 'dist-electron/main/main.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['electron', 'better-sqlite3'],
  sourcemap: true,
});

await build({
  entryPoints: ['src/preload/preload.ts'],
  outfile: 'dist-electron/preload/preload.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['electron'],
  sourcemap: true,
});

console.log('✓ Electron main & preload bundled to dist-electron/main/main.cjs and dist-electron/preload/preload.cjs');

