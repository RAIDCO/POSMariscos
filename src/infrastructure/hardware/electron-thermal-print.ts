import { BrowserWindow } from 'electron';
import type { PrinterConfigDto, SystemPrinterDto } from '../../application/hardware-types';
import type { OsPrinterDelegate } from './printer';
import { WindowsRawPrinter } from './windows-raw-print';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function buildThermalReceiptHtml(text: string, paperWidthMm: 58 | 80): string {
  const widthCss = paperWidthMm === 58 ? '54mm' : '74mm';
  const fontSizePx = paperWidthMm === 58 ? '11px' : '12px';
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: ${paperWidthMm}mm auto; margin: 0; }
    html, body {
      margin: 0;
      padding: 2mm;
      width: ${widthCss};
      background: #fff;
      color: #000;
      font-family: 'Consolas', 'Cascadia Mono', 'Courier New', monospace;
      font-size: ${fontSizePx};
      line-height: 1.3;
    }
    pre {
      margin: 0;
      white-space: pre-wrap;
      word-break: break-word;
      font: inherit;
    }
  </style>
</head>
<body><pre>${escapeHtml(text)}</pre></body>
</html>`;
}

export function createElectronPrinterDelegate(
  getMainWindow: () => BrowserWindow | null,
): OsPrinterDelegate {
  const raw = process.platform === 'win32' ? new WindowsRawPrinter() : null;
  return {
    ...(raw
      ? {
          sendRaw: (data: Uint8Array, deviceName: string, title: string) =>
            raw.send(data, deviceName, title),
        }
      : {}),

    async listPrinters(): Promise<SystemPrinterDto[]> {
      const win = getMainWindow();
      if (!win || win.isDestroyed()) return [];
      const printers = await win.webContents.getPrintersAsync();
      return printers.map((p) => ({
        name: p.name,
        displayName: p.displayName || p.name,
        isDefault: Boolean(p.isDefault),
        status: p.status,
      }));
    },

    async printText(text: string, config: PrinterConfigDto, _title: string): Promise<void> {
      const deviceName = config.deviceName;
      if (!deviceName) {
        throw new Error('No printer configured');
      }
      const printWin = new BrowserWindow({
        show: false,
        width: 320,
        height: 600,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
      try {
        const html = buildThermalReceiptHtml(text, config.paperWidthMm);
        await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
        await new Promise<void>((resolve, reject) => {
          printWin.webContents.print(
            {
              silent: true,
              printBackground: true,
              deviceName,
              margins: { marginType: 'none' },
            },
            (success, failureReason) => {
              if (success) {
                resolve();
              } else {
                reject(new Error(failureReason || 'Print job rejected by Windows spooler'));
              }
            },
          );
        });
      } finally {
        if (!printWin.isDestroyed()) {
          printWin.close();
        }
      }
    },
  };
}
