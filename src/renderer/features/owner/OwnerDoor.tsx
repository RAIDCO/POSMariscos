import React, { useState } from 'react';
import { posClient } from '../../api';
import { Button, PinInput } from '../../components/ui/controls';
import { Modal } from '../../components/ui/Modal';
import { NumPad } from '../../components/ui/NumPad';
import { errorMessage } from '../../error-messages';

/** The owner types the passcode and their sections appear in the menu. */
export function OwnerDoor({
  onEntered,
  onClose,
}: {
  onEntered: () => Promise<void>;
  onClose: () => void;
}): React.JSX.Element {
  const [pin, setPin] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const type = (value: string) => {
    setPin(value.replace(/\D/g, '').slice(0, 8));
    setProblem(null);
  };

  const enter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checking || pin === '') return;
    setChecking(true);
    try {
      await posClient.enterAsOwner(pin);
      await onEntered();
    } catch (err) {
      setPin('');
      setProblem(errorMessage(err));
      setChecking(false);
    }
  };

  return (
    <Modal title="Entrar como jefe" onClose={onClose} maxWidthClass="max-w-xs">
      <form onSubmit={(e) => void enter(e)}>
        <PinInput
          value={pin}
          onChange={type}
          autoFocus
          aria-label="Clave del jefe"
          placeholder="Clave"
          className="min-h-14 text-center text-2xl"
        />
        {problem && (
          <p role="alert" className="mt-2 text-center text-sm font-bold text-chile">
            {problem}
          </p>
        )}
        <NumPad code value={pin} onChange={type} className="mt-3" />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="mt-3 w-full"
          disabled={pin === '' || checking}
        >
          Entrar
        </Button>
      </form>
    </Modal>
  );
}
