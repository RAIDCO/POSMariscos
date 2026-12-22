export interface SystemPrinterDto {
  name: string;
  displayName: string;
  isDefault: boolean;
  status: number;
}

/**
 * direct: raw ESC/POS bytes, for ticket printers (cuts the paper and opens the drawer).
 * driver: a normal Windows print job, for office printers and "Print to PDF".
 */
export type PrintMethod = 'direct' | 'driver';

export interface PrinterConfigDto {
  deviceName: string | null;
  paperWidthMm: 58 | 80;
  openCashDrawer: boolean;
  /** Omitted means "decide by the printer's name". */
  method?: PrintMethod | undefined;
}

export interface PrintResultDto {
  /** True only when a printer really accepted the job. */
  printed: boolean;
  error?: string | undefined;
}

export interface SerialPortInfoDto {
  portId: string;
  portName: string;
  displayName: string;
  vendorId?: string | undefined;
  productId?: string | undefined;
}

/** PDF writers and fax drivers do not understand ESC/POS. */
export function resolvePrintMethod(config: PrinterConfigDto): PrintMethod {
  if (config.method) return config.method;
  return /pdf|xps|onenote|fax/i.test(config.deviceName ?? '') ? 'driver' : 'direct';
}
