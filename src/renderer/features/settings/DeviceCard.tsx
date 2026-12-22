import React from 'react';
import { Check } from 'lucide-react';
import { DeviceArt } from '../../components/art/DeviceArt';
import type { HardwareDevice } from '../../components/hardware/hardware-settings';
import { useHardware } from '../../components/hardware/HardwareContext';
import { Panel } from '../../components/ui/controls';
import { formatDate } from '../../format-time';

export function DeviceCard({
  device,
  title,
  status,
  statusTone = 'text-ink-muted',
  children,
}: {
  device: HardwareDevice;
  title: string;
  status: string;
  statusTone?: string | undefined;
  children: React.ReactNode;
}): React.JSX.Element {
  const testedAt = useHardware().settings.testedAt[device];
  return (
    <Panel className="p-5">
      <header className="flex items-center gap-4">
        <DeviceArt device={device} />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold text-ink">{title}</h2>
          <p className={`text-sm font-bold ${statusTone}`}>{status}</p>
        </div>
        {testedAt && (
          <span className="flex items-center gap-1.5 self-start text-[13px] font-bold text-limon">
            <Check className="h-4 w-4" strokeWidth={3} />
            Probado el {formatDate(testedAt)}
          </span>
        )}
      </header>
      <div className="mt-4 space-y-4">{children}</div>
    </Panel>
  );
}

/** Help that stays out of the way until something does not work. */
export function Trouble({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <details className="group border-t border-line pt-3 text-sm">
      <summary className="cursor-pointer font-bold text-ink-muted hover:text-ink">{title}</summary>
      <div className="mt-3 space-y-3 text-ink">{children}</div>
    </details>
  );
}
