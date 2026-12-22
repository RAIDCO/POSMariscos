import React from 'react';
import { Cable } from 'lucide-react';
import type { SerialPortInfoDto } from '../../../application/hardware-types';
import { Button } from '../ui/controls';
import { Modal, ModalActions } from '../ui/Modal';

/** The scale's own USB port or the usual USB-to-serial cables, by USB vendor number. */
const CABLE_MAKERS: Record<number, string> = {
  0x0483: 'USB de Torrey PCR',
  0x0403: 'cable FTDI',
  0x1a86: 'cable CH340',
  0x067b: 'cable Prolific',
  0x10c4: 'cable Silicon Labs',
};

function describePort(port: SerialPortInfoDto): {
  label: string;
  likely: boolean;
} {
  const maker = CABLE_MAKERS[Number(port.vendorId)];
  if (maker) return { label: `Parece el de la báscula (${maker})`, likely: true };
  if (/bluetooth/i.test(port.displayName))
    return { label: 'Bluetooth, casi seguro no es', likely: false };
  return {
    label: port.vendorId ? 'Aparato USB' : 'Puerto de la computadora',
    likely: false,
  };
}

export function SerialPortPicker({
  ports,
  onChoose,
}: {
  ports: SerialPortInfoDto[];
  onChoose: (portId: string) => void;
}): React.JSX.Element {
  const sorted = [...ports].sort(
    (a, b) => Number(describePort(b).likely) - Number(describePort(a).likely),
  );
  return (
    <Modal
      title={
        ports.length > 0 ? '¿Cuál es el cable de la báscula?' : 'No se ve ningún cable conectado'
      }
      subtitle={
        ports.length > 0
          ? 'Si no sabes, elige el primero. Si no funciona, desconecta el cable: el que desaparezca de la lista es ese.'
          : 'Conecta el cable de la báscula a un puerto USB, espera unos segundos e intenta de nuevo. Si sigue sin aparecer, instala el programa (driver) que venía con el cable.'
      }
      onClose={() => onChoose('')}
    >
      <ul className="space-y-2">
        {sorted.map((port) => (
          <li key={port.portId}>
            <button
              type="button"
              onClick={() => onChoose(port.portId)}
              className="flex w-full items-center gap-3 rounded-xl border border-line px-4 py-3 text-left transition-colors hover:border-cobalt hover:bg-cobalt-wash"
            >
              <Cable className="h-5 w-5 shrink-0 text-cobalt" />
              <span className="min-w-0">
                <span className="block truncate font-bold text-ink">{port.displayName}</span>
                <span className="block text-[13px] text-ink-muted">
                  {port.portName}, {describePort(port).label}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <ModalActions>
        <Button onClick={() => onChoose('')}>{ports.length > 0 ? 'Cancelar' : 'Entendido'}</Button>
      </ModalActions>
    </Modal>
  );
}
