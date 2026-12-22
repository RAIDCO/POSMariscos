import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import path from 'node:path';

/**
 * Sends raw bytes to a Windows printer using the system's own print queue (winspool). It runs in a
 * small PowerShell helper that stays open, so there is no native module to compile and only the
 * first ticket pays the start-up time.
 *
 * Protocol, one line per job: base64(printer) base64(title) base64(data) [base64(output file)].
 * The helper answers "OK" or "ERR <message>".
 */
const HELPER_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class RawPrint {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct DocInfo { public string Name; public string Output; public string DataType; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool OpenPrinterW(string name, out IntPtr handle, IntPtr defaults);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern int StartDocPrinterW(IntPtr h, int level, ref DocInfo info);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)]
  static extern bool WritePrinter(IntPtr h, byte[] data, int count, out int written);
  static void Check(bool ok) { if (!ok) throw new Win32Exception(Marshal.GetLastWin32Error()); }
  public static void Send(string printer, string title, byte[] data, string output) {
    IntPtr h;
    Check(OpenPrinterW(printer, out h, IntPtr.Zero));
    try {
      DocInfo info = new DocInfo { Name = title, Output = output, DataType = "RAW" };
      Check(StartDocPrinterW(h, 1, ref info) != 0);
      try {
        Check(StartPagePrinter(h));
        int written;
        Check(WritePrinter(h, data, data.Length, out written));
        if (written != data.Length) throw new Exception("La impresora no recibio el ticket completo");
        Check(EndPagePrinter(h));
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
'@
function Read-Text($v) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($v)) }
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $p = $line.Split(' ')
    $out = if ($p.Length -gt 3) { Read-Text $p[3] } else { $null }
    [RawPrint]::Send((Read-Text $p[0]), (Read-Text $p[1]), [Convert]::FromBase64String($p[2]), $out)
    [Console]::Out.WriteLine('OK')
  } catch {
    $e = $_.Exception
    while ($e.InnerException) { $e = $e.InnerException }
    [Console]::Out.WriteLine('ERR ' + ($e.Message -replace '\\s+', ' '))
  }
}
`;

const JOB_TIMEOUT_MS = 20_000;
const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');

export class WindowsRawPrinter {
  private helper: ChildProcessWithoutNullStreams | null = null;
  private queue: Promise<void> = Promise.resolve();

  /** One job at a time, in order. outputFile is only for tests: it captures the job in a file. */
  send(data: Uint8Array, printer: string, title: string, outputFile?: string): Promise<void> {
    const job = this.queue.then(() => this.runJob(data, printer, title, outputFile));
    this.queue = job.catch(() => undefined);
    return job;
  }

  dispose(): void {
    this.helper?.kill();
    this.helper = null;
  }

  private getHelper(): ChildProcessWithoutNullStreams {
    const current = this.helper;
    if (current && current.exitCode === null && current.signalCode === null && current.stdin.writable) {
      return current;
    }
    const powershell = path.join(
      process.env['SystemRoot'] ?? 'C:\\Windows',
      'System32\\WindowsPowerShell\\v1.0\\powershell.exe',
    );
    const encoded = Buffer.from(HELPER_SCRIPT, 'utf16le').toString('base64');
    const child = spawn(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      windowsHide: true,
    });
    // Between jobs nobody else listens, and an unheard error would close the whole program.
    child.on('error', () => undefined);
    child.stdin.on('error', () => undefined);
    this.helper = child;
    return child;
  }

  private runJob(data: Uint8Array, printer: string, title: string, outputFile?: string): Promise<void> {
    const child = this.getHelper();
    return new Promise<void>((resolve, reject) => {
      let answer = '';
      let problem = '';
      const finish = (error?: string) => {
        clearTimeout(timer);
        child.stdout.off('data', onData);
        child.stderr.off('data', onError);
        child.off('exit', onExit);
        child.off('error', onSpawnError);
        child.stdin.off('error', onSpawnError);
        if (error === undefined) resolve();
        else reject(new Error(error));
      };
      const onData = (chunk: Buffer) => {
        answer += chunk.toString('utf8');
        const end = answer.indexOf('\n');
        if (end === -1) return;
        const line = answer.slice(0, end).trim();
        finish(line === 'OK' ? undefined : line.replace(/^ERR /, ''));
      };
      const onError = (chunk: Buffer) => { problem += chunk.toString('utf8'); };
      const onExit = () => finish(problem.slice(0, 300) || 'El servicio de impresión se cerró.');
      const onSpawnError = (err: Error) => finish(err.message);
      const timer = setTimeout(() => {
        this.dispose();
        finish('La impresora no respondió. Revisa que esté encendida y con papel.');
      }, JOB_TIMEOUT_MS);

      child.stdout.on('data', onData);
      child.stderr.on('data', onError);
      child.once('exit', onExit);
      child.once('error', onSpawnError);
      child.stdin.once('error', onSpawnError);
      const parts = [b64(printer), b64(title), Buffer.from(data).toString('base64')];
      if (outputFile) parts.push(b64(outputFile));
      child.stdin.write(`${parts.join(' ')}\n`);
    });
  }
}
