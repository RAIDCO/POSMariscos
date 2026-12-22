export interface SystemPrinterDto {
  name: string;
  displayName: string;
  isDefault: boolean;
  status: number;
}

export interface PrinterConfigDto {
  deviceName: string | null;
  paperWidthMm: 58 | 80;
  openCashDrawer: boolean;
}

export interface PrintResultDto {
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
