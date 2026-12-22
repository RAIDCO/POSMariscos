import React, { useState } from 'react';
import { SCALE_BAUD_RATES, type ScaleProtocol } from '../../../domain/hardware';
import { useHardware } from '../../components/hardware/HardwareContext';
import { describeScale, formatKg } from '../../components/hardware/ScaleReadout';
import { Button, ChoiceChip, Field, FieldGroup } from '../../components/ui/controls';
import { DeviceCard, Trouble } from './DeviceCard';

const PRACTICE: { label: string; kg: number }[] = [
  { label: 'Vacía', kg: 0 },
  { label: 'Una bolsa', kg: 0.35 },
  { label: 'Camarón', kg: 1.25 },
  { label: 'Una caja', kg: 9.85 },
  { label: 'Sin ponerla en cero', kg: -0.02 },
  { label: 'Demasiado peso', kg: 45 },
];

export function ScaleCard(): React.JSX.Element {
  const { scale, settings } = useHardware();
  const [practiceKg, setPracticeKg] = useState(0);
  const [baudRate, setBaudRate] = useState(settings.scaleBaudRate);
  const [protocol, setProtocol] = useState<ScaleProtocol>(settings.scaleProtocol);
  const connected = scale.mode === 'live' || scale.mode === 'practice';
  const status = describeScale(scale);

  return (
    <DeviceCard
      device="scale"
      title="Báscula"
      status={
        scale.mode === 'live'
          ? 'Conectada'
          : scale.mode === 'practice'
            ? 'De práctica, no es un peso real'
            : status.text
      }
      statusTone={
        scale.mode === 'live' ? 'text-limon' : scale.mode === 'practice' ? 'text-mango' : undefined
      }
    >
      {scale.mode === 'connecting' && (
        <p className="text-sm text-ink">
          Buscando la báscula, puede tardar unos segundos…
          {scale.trying && (
            <span className="block text-ink-muted">
              {scale.trying.protocol === 'TORREY_PCR' ? 'Pidiéndole' : 'Esperando'} el peso a{' '}
              {scale.trying.baudRate} baudios
            </span>
          )}
        </p>
      )}

      {connected && (
        <div className="rounded-xl bg-hielo px-5 py-4">
          <span className="numerals text-[64px] font-extrabold text-ink">
            {formatKg(scale.netMilli)}
          </span>
          <span className="ml-2 text-lg font-bold text-ink-muted">kg</span>
          <p className={`font-bold ${status.tone}`}>{status.text}</p>
        </div>
      )}

      {scale.mode === 'practice' && (
        <FieldGroup
          label="Pon algo en la báscula de práctica"
          hint="Luego ve a Vender y pesa un producto: funciona igual que con la de verdad."
        >
          <div className="flex flex-wrap gap-1.5">
            {PRACTICE.map((p) => (
              <ChoiceChip
                key={p.label}
                selected={practiceKg === p.kg}
                onClick={() => {
                  setPracticeKg(p.kg);
                  scale.putPracticeWeight(p.kg);
                }}
              >
                {p.label}
              </ChoiceChip>
            ))}
          </div>
          <input
            type="range"
            aria-label="Peso de práctica en kilos"
            min={0}
            max={20}
            step={0.005}
            value={Math.min(20, Math.max(0, practiceKg))}
            onChange={(e) => {
              setPracticeKg(Number(e.target.value));
              scale.putPracticeWeight(Number(e.target.value));
            }}
            className="mt-4 w-full accent-cobalt"
          />
        </FieldGroup>
      )}

      {scale.mode === 'off' && (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink">
          <li>Prende la báscula y espera a que marque cero.</li>
          <li>
            Conecta el cable USB del costado de la báscula. Es de punta cuadrada, como el de las
            impresoras.
          </li>
          <li>Toca Conectar báscula y elígela en la lista. Lo demás se averigua solo.</li>
        </ol>
      )}

      {scale.error && (
        <p className="rounded-xl bg-chile-wash px-4 py-3 text-sm font-bold text-chile">
          {scale.error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {connected ? (
          <Button onClick={() => void scale.disconnect()}>
            {scale.mode === 'practice' ? 'Terminar práctica' : 'Desconectar'}
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              disabled={scale.mode === 'connecting' || !scale.supported}
              onClick={() => void scale.connect()}
            >
              Conectar báscula
            </Button>
            <Button
              disabled={scale.mode === 'connecting'}
              onClick={() => void scale.startPractice()}
            >
              Practicar sin báscula
            </Button>
          </>
        )}
      </div>

      <Trouble title={connected ? 'Ver lo que manda la báscula' : '¿No conecta?'}>
        {connected ? (
          <ul className="max-h-48 overflow-y-auto rounded-lg bg-ink px-3 py-2 font-mono text-[13px] text-white select-text">
            {scale.frames.length === 0 && <li className="text-white/70">Todavía nada</li>}
            {scale.frames.map((f) => (
              <li key={f.id} className={f.understood ? '' : 'text-[#f5ca5c]'}>
                {f.text}
                {!f.understood && '  (no se entiende)'}
              </li>
            ))}
          </ul>
        ) : (
          <>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Torrey PCR: si está configurada para imprimir, no le da el peso a la computadora.
                Oprime ON, TARA, +, M1, M2 y luego 2 para dejarla en «solo peso».
              </li>
              <li>
                Si no aparece en la lista, prueba otro cable USB: algunos solo cargan. En Windows 8
                o anterior falta el driver que está en la página de Torrey.
              </li>
              <li>
                Si la pantalla de la báscula se queda en rayitas, quita todo del plato y oprime
                CERO.
              </li>
              <li>Cierra otros programas que usen la báscula.</li>
              <li>
                Con otra marca, busca en su manual «puerto serie» y escribe aquí los mismos datos:
              </li>
            </ul>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Velocidad (baudios)" className="w-40">
                <select
                  value={baudRate}
                  onChange={(e) => setBaudRate(Number(e.target.value))}
                  className="field-control"
                >
                  {[...SCALE_BAUD_RATES].map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="¿Cómo da el peso?" className="min-w-52 flex-1">
                <select
                  value={protocol}
                  onChange={(e) => setProtocol(e.target.value as ScaleProtocol)}
                  className="field-control"
                >
                  <option value="TORREY_PCR">Cuando se lo piden (letra P)</option>
                  <option value="TORREY_CONTINUOUS">Lo manda sola todo el tiempo</option>
                </select>
              </Field>
              <Button
                disabled={!scale.supported || scale.mode === 'connecting'}
                onClick={() => void scale.connect({ baudRate, protocol })}
              >
                Conectar así
              </Button>
            </div>
          </>
        )}
      </Trouble>
    </DeviceCard>
  );
}
