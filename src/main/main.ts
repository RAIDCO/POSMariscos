import path from 'node:path';
import { app, BrowserWindow, ipcMain, safeStorage, session } from 'electron';
import type { SerialPortInfoDto } from '../application/hardware-types';
import { createElectronPrinterDelegate } from '../infrastructure/hardware/electron-thermal-print';
import type { SecretCipher } from '../infrastructure/sync/cloud-credentials';
import { startAutoSync } from './auto-sync';
import { loadPublicCloudEnv } from './dev-env';
import { createPosRuntime, dispatchPosMethod, resolveDefaultDbPaths } from './dispatcher';

let mainWindow: BrowserWindow | null = null;
let pendingSerialCallback: ((portId: string) => void) | null = null;

// A practice folder gets its own window storage too, so it never mixes with the real store.
const practiceDir = process.env['POS_DATA_DIR'];
if (practiceDir) app.setPath('userData', path.join(practiceDir, 'electron'));

// Two windows writing to the same drawer would only confuse; the second one shows the first.
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

/** The cloud password is readable only by this Windows user. */
function createWindowsCipher(): SecretCipher | undefined {
  if (!safeStorage.isEncryptionAvailable()) return undefined;
  return {
    encrypt: (plain) => `enc:${safeStorage.encryptString(plain).toString('base64')}`,
    decrypt: (stored) => {
      if (!stored.startsWith('enc:')) return null;
      try {
        return safeStorage.decryptString(Buffer.from(stored.slice(4), 'base64'));
      } catch {
        return null;
      }
    },
  };
}

function getAppRootDir(): string {
  return app.getAppPath();
}

function createWindow(): void {
  const appRoot = getAppRootDir();
  const preloadPath = path.join(appRoot, 'dist-electron/preload/preload.cjs');

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 780,
    minHeight: 600,
    title: 'Mariscos',
    icon: path.join(appRoot, 'build/icon.png'),
    autoHideMenuBar: true,
    backgroundColor: '#EEF2F5',
    webPreferences: {
      // Non-negotiable Electron security rules from SPEC.md
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: preloadPath,
    },
  });

  // Deny any popup / external window creation by default
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const devServerUrl = process.env['VITE_DEV_SERVER_URL'];
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    const indexHtml = path.join(appRoot, 'dist/index.html');
    void mainWindow.loadFile(indexHtml);
  }
}

void app.whenReady().then(() => {
  // Enforce strict Content-Security-Policy
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' http://localhost:5173;",
        ],
      },
    });
  });

  // Allow Web Serial API for commercial RS-232/USB scales (Torrey PCR series)
  const allowed = new Set<string>(['serial', 'clipboard-sanitized-write']);
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));
  session.defaultSession.setPermissionRequestHandler((_wc, permission, done) =>
    done(allowed.has(permission)),
  );
  session.defaultSession.setDevicePermissionHandler((details) => details.deviceType === 'serial');
  session.defaultSession.on('select-serial-port', (event, portList, _wc, callback) => {
    event.preventDefault();
    if (pendingSerialCallback) {
      pendingSerialCallback('');
      pendingSerialCallback = null;
    }

    const ports: SerialPortInfoDto[] = portList.map((p) => ({
      portId: p.portId,
      portName: p.portName,
      displayName: p.displayName || p.portName,
      vendorId: p.vendorId,
      productId: p.productId,
    }));

    if (ports.length === 0) {
      callback('');
      mainWindow?.webContents.send('pos:serial-ports', []);
      return;
    }

    pendingSerialCallback = callback;
    mainWindow?.webContents.send('pos:serial-ports', ports);
  });

  ipcMain.handle('pos:choose-serial-port', (_event, portId: string) => {
    if (pendingSerialCallback) {
      const cb = pendingSerialCallback;
      pendingSerialCallback = null;
      cb(typeof portId === 'string' ? portId : '');
    }
  });

  if (!app.isPackaged) loadPublicCloudEnv(getAppRootDir());
  const { dbPath, backupDir } = resolveDefaultDbPaths(app.getPath('userData'));
  const runtime = createPosRuntime(dbPath, backupDir, createWindowsCipher());
  runtime.printer.attachOsDelegate(createElectronPrinterDelegate(() => mainWindow));

  startAutoSync(runtime);

  ipcMain.handle('pos:rpc', async (_event, payload: { method: string; args: unknown[] }) => {
    return dispatchPosMethod(runtime, payload.method, payload.args);
  });

  createWindow();

  if (process.env['POS_SMOKE_TEST'] === '1') {
    setTimeout(() => {
      app.quit();
    }, 1200);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
