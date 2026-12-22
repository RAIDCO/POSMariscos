import { contextBridge, ipcRenderer } from 'electron';
import type { SerialPortInfoDto } from '../application/hardware-types';
import type { PosApi } from '../application/ipc-contract';
import { createPosRequests } from '../application/rpc-client';

const posApi: PosApi = {
  ...createPosRequests((method, args) => ipcRenderer.invoke('pos:rpc', { method, args })),
  chooseSerialPort: (portId: string) =>
    ipcRenderer.invoke('pos:choose-serial-port', portId) as Promise<void>,
  onSerialPortPicker: (cb: (ports: SerialPortInfoDto[]) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, ports: SerialPortInfoDto[]) => cb(ports);
    ipcRenderer.on('pos:serial-ports', listener);
    return () => {
      ipcRenderer.removeListener('pos:serial-ports', listener);
    };
  },
};

contextBridge.exposeInMainWorld('posApi', posApi);
