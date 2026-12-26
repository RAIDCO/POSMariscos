import type { ClockPort, PinPort, PosRepositoryPort } from './ports';

/** The one the program is born with. */
export const FACTORY_PIN = '1234';

export class PinAuthorizationError extends Error {
  constructor(
    message: string,
    public readonly lockedUntilIso?: string | undefined,
  ) {
    super(message);
    this.name = 'PinAuthorizationError';
  }
}

export interface PinRequest {
  action: string;
  workerId?: string | null | undefined;
  entity?: string | null | undefined;
  entityId?: string | null | undefined;
}

export interface OwnerDto {
  /** The owner typed the passcode and has not left. */
  inside: boolean;
  /** Still the passcode the program came with, which everybody knows. */
  factoryPin: boolean;
}

/**
 * The door to everything that only the owner does. It lives in the main process, so the screens
 * cannot open it by themselves, and it is always closed when the program starts. Every refused
 * attempt leaves a trace in the audit log.
 */
export class PinGuard {
  private state: OwnerDto = { inside: false, factoryPin: false };

  constructor(
    private readonly repo: Pick<PosRepositoryPort, 'recordAudit'>,
    private readonly pinPort: PinPort,
    private readonly clock: ClockPort,
  ) {}

  get owner(): OwnerDto {
    return { ...this.state };
  }

  enter(pin: string): void {
    this.verify(pin, { action: 'enter_as_owner' });
    this.state = { inside: true, factoryPin: pin === FACTORY_PIN };
  }

  leave(): void {
    this.state = { inside: false, factoryPin: false };
  }

  requireOwner(request: PinRequest): void {
    if (this.state.inside) return;
    this.deny(request, 'denied_owner_outside', {});
    throw new PinAuthorizationError('Only the owner can do this');
  }

  /** For what can be authorized from the counter: the owner is inside, or types the passcode. */
  authorize(pin: string | undefined, request: PinRequest): void {
    if (pin || !this.state.inside) this.verify(pin, request);
  }

  verify(pin: string | undefined, request: PinRequest): void {
    if (!pin) {
      this.deny(request, 'denied_missing_pin', { reason: 'missing_pin' });
      throw new PinAuthorizationError('Manager PIN is required for this action');
    }
    const res = this.pinPort.verifyPin(pin);
    if (res.ok) return;

    this.deny(request, 'denied_invalid_pin', {
      reason: res.lockedUntilIso ? 'locked_out' : 'wrong_pin',
      lockedUntilIso: res.lockedUntilIso ?? null,
    });
    throw new PinAuthorizationError(
      res.lockedUntilIso
        ? `PIN locked due to failed attempts until ${res.lockedUntilIso}`
        : 'Invalid manager PIN',
      res.lockedUntilIso,
    );
  }

  /** A wrong current passcode counts as a failed attempt, exactly like at the door. */
  changePin(currentPin: string, newPin: string): boolean {
    try {
      this.verify(currentPin, { action: 'change_pin', entity: 'settings', entityId: 'manager_pin' });
    } catch (err) {
      if (err instanceof PinAuthorizationError && !err.lockedUntilIso) return false;
      throw err;
    }
    const changed = this.pinPort.changePin(currentPin, newPin);
    if (changed) this.state = { ...this.state, factoryPin: newPin === FACTORY_PIN };
    this.repo.recordAudit({
      action: 'change_pin',
      entity: 'settings',
      entityId: 'manager_pin',
      workerId: null,
      pinUsed: true,
      detail: { changed },
      nowIso: this.clock.nowIso(),
    });
    return changed;
  }

  private deny(request: PinRequest, kind: string, detail: Record<string, unknown>): void {
    this.repo.recordAudit({
      action: `${request.action}:${kind}`,
      entity: request.entity ?? null,
      entityId: request.entityId ?? null,
      workerId: request.workerId ?? null,
      pinUsed: false,
      detail,
      nowIso: this.clock.nowIso(),
    });
  }
}
