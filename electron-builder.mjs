import fs from 'node:fs';
import path from 'node:path';

/** What goes inside the installer. Used by scripts/build-installer.mjs. */
export default {
  appId: 'mx.mariscos.pos',
  productName: 'Atlántico',
  copyright: 'Atlántico',
  // The database library already brings a file that works in Electron, so nothing is compiled.
  npmRebuild: false,
  electronDist: 'node_modules/electron/dist',
  electronLanguages: ['es', 'es-419', 'en-US'],
  // Everything else is already bundled in dist and dist-electron.
  files: [
    'dist/**',
    'dist-electron/main/main.cjs',
    'dist-electron/preload/preload.cjs',
    'dist-electron/cloud.json',
    'build/icon.png',
    'package.json',
    '!**/*.map',
    '!node_modules/better-sqlite3/{src,deps,binding.gyp}',
    '!node_modules/better-sqlite3/prebuilds/!(win32-x64.node)',
    '!node_modules/node-addon-api',
  ],
  asarUnpack: ['node_modules/better-sqlite3/prebuilds/*.node'],
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
  },
  win: { executableName: 'Atlantico', icon: 'build/icon.png', target: [{ target: 'nsis', arch: ['x64'] }] },
  nsis: {
    // Double click and done: no questions, no administrator, and the shop's data is never touched.
    oneClick: true,
    perMachine: false,
    deleteAppDataOnUninstall: false,
    createDesktopShortcut: 'always',
    shortcutName: 'Atlántico',
    artifactName: 'Instalar Atlantico.${ext}',
    installerLanguages: ['es_ES'],
    language: '3082',
    differentialPackage: false,
    packElevateHelper: false,
  },
  publish: null,
  // Electron's own welcome screen, of no use here.
  afterPack: ({ appOutDir }) =>
    fs.rmSync(path.join(appOutDir, 'resources/default_app.asar'), { force: true }),
};
