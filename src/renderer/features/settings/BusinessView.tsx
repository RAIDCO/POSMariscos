import React, { useState } from 'react';
import type { BusinessProfileDto, DemoDataStatusDto } from '../../../application/store-types';
import { buildSaleTicket, renderTicketText } from '../../../application/ticket-format';
import type { SaleDto } from '../../../application/types';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field, Panel, PinInput } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { TicketPreview } from '../sales/ReceiptModal';

const EXAMPLE_SALE: SaleDto = {
  id: 'example',
  terminalId: '',
  folio: 128,
  workerId: '',
  workerName: 'Lupita',
  customerId: null,
  customerName: null,
  priceList: 'retail',
  totalCents: 30625,
  status: 'completed',
  voidedReason: null,
  voidedAt: null,
  replacesSaleId: null,
  createdAt: '2026-01-15T18:30:00.000Z',
  items: [
    {
      id: 'line',
      productId: '',
      productName: 'Camarón gigante',
      baseUnit: 'kg',
      presentationId: null,
      presentationName: null,
      qtyMilli: 1250,
      unitPriceCents: 24500,
      lineTotalCents: 30625,
      batchesConsumed: [],
    },
  ],
  payments: [{ id: 'pay', method: 'cash', amountCents: 30625 }],
};

export function BusinessView({
  business,
  demoData,
  workerId,
  onRefresh,
  onNotify,
}: {
  business: BusinessProfileDto;
  demoData: DemoDataStatusDto;
  workerId: string;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [form, setForm] = useState(business);
  const set = (key: keyof BusinessProfileDto) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setForm(await posClient.saveBusinessProfile(form));
      await onRefresh();
      onNotify('Datos del ticket guardados');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {demoData.present && (
        <StartFromZero
          demoData={demoData}
          workerId={workerId}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      <Panel className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        <form onSubmit={(e) => void save(e)} className="space-y-4">
          <h2 className="text-lg font-extrabold text-ink">Lo que dice el ticket</h2>
          <Field label="Nombre del negocio">
            <input
              type="text"
              required
              maxLength={60}
              value={form.name}
              onChange={set('name')}
              className="field-control text-lg font-bold"
            />
          </Field>
          <Field label="Dirección (opcional)">
            <input
              type="text"
              maxLength={120}
              value={form.address}
              onChange={set('address')}
              className="field-control"
            />
          </Field>
          <Field label="Teléfono o WhatsApp (opcional)">
            <input
              type="tel"
              maxLength={40}
              value={form.phone}
              onChange={set('phone')}
              className="field-control"
            />
          </Field>
          <Field label="Mensaje al final (opcional)">
            <input
              type="text"
              maxLength={160}
              value={form.footer}
              onChange={set('footer')}
              placeholder="Gracias por su compra"
              className="field-control"
            />
          </Field>
          <Button type="submit" variant="primary" disabled={!form.name.trim()}>
            Guardar
          </Button>
        </form>
        <div className="rounded-xl bg-hielo p-5">
          <TicketPreview text={renderTicketText(buildSaleTicket(EXAMPLE_SALE, form))} />
        </div>
      </Panel>

      <ChangePin onNotify={onNotify} />
    </div>
  );
}

function StartFromZero({
  demoData,
  workerId,
  onRefresh,
  onNotify,
}: {
  demoData: DemoDataStatusDto;
  workerId: string;
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [pin, setPin] = useState('');
  const [asking, setAsking] = useState(false);

  const clear = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { backupPath } = await posClient.clearDemoData(workerId, pin);
      await onRefresh();
      onNotify(`Listo, empieza de cero. Lo anterior quedó respaldado en ${backupPath}`);
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="text-lg font-extrabold text-ink">Todavía hay datos de ejemplo</h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-muted">
        Hay ocho productos inventados y unos clientes para practicar. Cuando estén listos para
        vender de verdad, bórralos. Tus productos se quedan con su precio y su foto; lo que hay de
        cada uno se vuelve a contar.
        {demoData.salesCount > 0 &&
          ` También se borran las ${demoData.salesCount} ventas hechas hasta ahora.`}{' '}
        Se guarda un respaldo antes.
      </p>
      {asking ? (
        <form onSubmit={(e) => void clear(e)} className="mt-4 flex flex-wrap items-end gap-2">
          <Field label="PIN del encargado">
            <PinInput value={pin} onChange={setPin} autoFocus />
          </Field>
          <Button type="submit" variant="danger" disabled={!pin.trim()}>
            Borrar lo de ejemplo
          </Button>
          <Button variant="ghost" onClick={() => setAsking(false)}>
            Todavía no
          </Button>
        </form>
      ) : (
        <Button className="mt-4" onClick={() => setAsking(true)}>
          Empezar de cero
        </Button>
      )}
    </Panel>
  );
}

function ChangePin({ onNotify }: { onNotify: Notify }): React.JSX.Element {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const mismatch = repeat !== '' && next !== repeat;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!(await posClient.changeManagerPin(current, next))) {
        onNotify('El PIN actual no es correcto.', 'error');
        return;
      }
      setCurrent('');
      setNext('');
      setRepeat('');
      onNotify('PIN del encargado cambiado');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="text-lg font-extrabold text-ink">PIN del encargado</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Se pide para cancelar ventas, cambiar precios y ver la ganancia. De fábrica es 1234:
        cámbialo antes de abrir.
      </p>
      <form onSubmit={(e) => void save(e)} className="mt-4 flex flex-wrap items-end gap-3">
        <Field label="PIN actual">
          <PinInput value={current} onChange={setCurrent} className="w-36" />
        </Field>
        <Field label="PIN nuevo, de 4 a 8 números">
          <PinInput value={next} onChange={setNext} className="w-44" />
        </Field>
        <Field label={mismatch ? 'No es igual al nuevo' : 'Repite el nuevo'}>
          <PinInput value={repeat} onChange={setRepeat} className="w-44" aria-invalid={mismatch} />
        </Field>
        <Button type="submit" disabled={!current || !/^\d{4,8}$/.test(next) || next !== repeat}>
          Cambiar PIN
        </Button>
      </form>
    </Panel>
  );
}
