import type { PosRuntime } from './dispatcher';

const EVERY_MS = 60_000;

/**
 * Uploads what is pending once a minute while a cloud is configured. Failures are saved for the
 * Ajustes screen and tried again on the next round; selling never waits for it.
 */
export function startAutoSync(runtime: Pick<PosRuntime, 'service'>, everyMs = EVERY_MS): () => void {
  const timer = setInterval(() => {
    const { cloudSync, pendingOutboxCount } = runtime.service.getHealthStatus();
    if (!cloudSync?.configured || pendingOutboxCount === 0) return;
    runtime.service.syncPendingOutbox().catch((err: unknown) => {
      console.error('Auto sync failed:', err instanceof Error ? err.message : String(err));
    });
  }, everyMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
