import React, { useState } from 'react';
import type { CashCutDto } from '../../../application/types';
import { formatMxn } from '../../../domain/format';
import { posClient } from '../../api';
import type { Notify } from '../../components/layout/navigation-types';
import { Button, Field } from '../../components/ui/controls';
import { errorMessage } from '../../error-messages';
import { describeDifference, tryCents } from './money-input';

/** The end of the day: count the drawer, see whether it adds up and close it. */
export function CloseCashForm({
  cut,
  openAccounts,
  onRefresh,
  onNotify,
}: {
  cut: CashCutDto;
  /** Who still has products waiting to be paid. */
  openAccounts: string[];
  onRefresh: () => Promise<void>;
  onNotify: Notify;
}): React.JSX.Element {
  const [counted, setCounted] = useState('');
  const [confirming, setConfirming] = useState(false);
  const cents = tryCents(counted);
  const diff = cents === null ? null : describeDifference(cents - cut.expectedCashCents);

  const close = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cents === null) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    try {
      await posClient.closeCashCut(cut.id, cents);
      await onRefresh();
      onNotify('Caja cerrada');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    }
  };

  return (
    <form onSubmit={(e) => void close(e)} className="border-t border-line pt-5">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <Field label="Al cerrar, ¿cuánto efectivo contaste?" className="w-60">
          <input
            type="text"
            inputMode="decimal"
            value={counted}
            onChange={(e) => {
              setCounted(e.target.value);
              setConfirming(false);
            }}
            placeholder="0.00"
            className="field-control numerals text-3xl font-bold"
          />
        </Field>
        {diff && (
          <span className={`numerals pb-2.5 text-[28px] font-bold ${diff.tone}`}>{diff.text}</span>
        )}
        {!confirming && (
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="ml-auto"
            disabled={cents === null}
          >
            Cerrar caja
          </Button>
        )}
      </div>
      {confirming && (
        <div className="mt-4 flex flex-wrap items-center justify-end gap-3 rounded-xl bg-sunk px-4 py-3">
          <p className="min-w-52 flex-1 font-bold text-ink">
            ¿Cerrar la caja con {formatMxn(cents ?? 0)}? Ya no se puede cambiar.
            {openAccounts.length > 0 && (
              <span className="block text-sm text-mango">
                Todavía hay productos sin cobrar en la cuenta de {openAccounts.join(', ')}.
              </span>
            )}
          </p>
          <Button size="lg" variant="ghost" onClick={() => setConfirming(false)}>
            No
          </Button>
          <Button type="submit" variant="primary" size="lg">
            Sí, cerrar
          </Button>
        </div>
      )}
    </form>
  );
}
