import type { ClockPort, PinPort, PosRepositoryPort } from './ports';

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
  workerId: string | null;
  entity: string | null;
  entityId: string | null;
}

/** Single gate for owner-only actions. Every denied attempt leaves a trace in the audit log. */
export class PinGuard {
  constructor(
    private readonly repo: Pick<PosRepositoryPort, 'recordAudit'>,
    private readonly pinPort: PinPort,
    private readonly clock: ClockPort,
  ) {}

  require(pin: string | undefined, request: PinRequest): void {
    const { action, workerId, entity, entityId } = request;
    const deny = (kind: string, detail: Record<string, unknown>) =>
      this.repo.recordAudit({
        action: `${action}:${kind}`,
        entity,
        entityId,
        workerId,
        pinUsed: false,
        detail,
        nowIso: this.clock.nowIso(),
      });

    if (!pin) {
      deny('denied_missing_pin', { reason: 'missing_pin' });
      throw new PinAuthorizationError('Manager PIN is required for this action');
    }
    const res = this.pinPort.verifyPin(pin);
    if (res.ok) return;

    deny('denied_invalid_pin', {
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
}
