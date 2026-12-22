import React from 'react';
import type { ProductDto } from '../../../application/types';
import { useHardware } from '../../components/hardware/HardwareContext';
import { ProductPicture } from '../../components/products/ProductPicture';
import { Button, FieldGroup } from '../../components/ui/controls';
import { findByBarcode } from '../sales/barcode-lookup';
import { DeviceCard, Trouble } from './DeviceCard';

export function ScannerCard({
  products,
  onRegisterBarcode,
}: {
  products: ProductDto[];
  onRegisterBarcode: (barcode: string) => void;
}): React.JSX.Element {
  const { lastScan, settings, updateSettings, simulateScan } = useHardware();
  const match = lastScan ? findByBarcode(products, lastScan.code) : null;
  const samples = products
    .flatMap((p) =>
      [p.barcode, ...p.presentations.map((x) => x.barcode)]
        .filter((c) => c !== null)
        .slice(0, 1)
        .map((code) => ({ code, name: p.name })),
    )
    .slice(0, 3);

  return (
    <DeviceCard
      device="scanner"
      title="Lector de códigos"
      status={settings.scannerEnabled ? 'Escuchando' : 'Apagado'}
      statusTone={settings.scannerEnabled ? 'text-limon' : undefined}
    >
      <div className="rounded-xl bg-hielo px-5 py-4" aria-live="polite">
        {lastScan ? (
          <>
            <div className="numerals text-[40px] leading-tight font-bold break-all text-ink select-text">
              {lastScan.code}
            </div>
            {match ? (
              <div className="mt-2 flex items-center gap-3">
                <ProductPicture product={match.product} size="sm" className="bg-surface" />
                <span className="font-bold text-ink">
                  {match.product.name}
                  {match.presentation && (
                    <span className="font-normal">, {match.presentation.name}</span>
                  )}
                </span>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-ink">
                  Se leyó bien, pero ese código no es de ningún producto.
                </span>
                <Button size="sm" onClick={() => onRegisterBarcode(lastScan.code)}>
                  Registrar producto
                </Button>
              </div>
            )}
          </>
        ) : (
          <p className="py-3 text-ink">
            Conecta el lector por USB y pasa cualquier producto. El código aparece aquí.
          </p>
        )}
      </div>

      {samples.length > 0 && (
        <FieldGroup label="Sin lector, haz como si hubieras pasado:">
          <div className="flex flex-wrap gap-1.5">
            {samples.map((s) => (
              <Button key={s.code} size="sm" onClick={() => simulateScan(s.code)}>
                {s.name}
              </Button>
            ))}
            <Button size="sm" onClick={() => simulateScan('7501000000000')}>
              Un código nuevo
            </Button>
          </div>
        </FieldGroup>
      )}

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={settings.scannerEnabled}
            onChange={(e) => updateSettings({ scannerEnabled: e.target.checked })}
            className="h-5 w-5 accent-cobalt"
          />
          Usar el lector
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={settings.scannerBeep}
            onChange={(e) => updateSettings({ scannerBeep: e.target.checked })}
            className="h-5 w-5 accent-cobalt"
          />
          Sonar al leer
        </label>
      </div>

      <Trouble title="¿No aparece el código?">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Abre el Bloc de notas y pasa un producto. Si ahí tampoco escribe números, el problema es
            el lector o su cable.
          </li>
          <li>
            Si ahí sí escribe, revisa que el lector esté en modo teclado USB (HID). Se cambia con un
            código de su instructivo.
          </li>
          <li>Conviene que termine con Enter; también se cambia con un código del instructivo.</li>
          {lastScan && lastScan.averageGapMs > 0 && (
            <li>
              La última lectura tardó {Math.round(lastScan.averageGapMs)} ms por número y{' '}
              {lastScan.suffix === 'none'
                ? 'no mandó Enter al final'
                : `terminó con ${lastScan.suffix === 'tab' ? 'Tab' : 'Enter'}`}
              .
            </li>
          )}
        </ul>
      </Trouble>
    </DeviceCard>
  );
}
