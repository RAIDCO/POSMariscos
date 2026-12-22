import { describe, expect, it } from 'vitest';
import type { PosBootstrapData } from '../src/application/ipc-contract';
import { createPosRuntime, dispatchPosMethod } from '../src/main/dispatcher';

describe('Zod IPC Dispatcher & Seeded Mariscos Database', () => {
  it('bootstraps 4 worker tabs, seeded mariscos catalog, fridge alerts, and validates RPC arguments with Zod', async () => {
    const runtime = createPosRuntime(':memory:');

    const bootstrap = (await dispatchPosMethod(runtime, 'bootstrap', [])) as PosBootstrapData;
    expect(bootstrap.workers.map((w) => w.name)).toEqual(['Mari', 'Don Pepe', 'Juan', 'Caja 4']);
    expect(bootstrap.carts).toHaveLength(4);
    expect(bootstrap.products.length).toBeGreaterThanOrEqual(8);

    // Verify seeded fridge alerts: Filete de Tilapia has aging alert (5d > 3d), Pulpo has low stock alert (2.5kg <= 6kg)
    const tilapia = bootstrap.products.find((p) => p.name.includes('Tilapia'))!;
    expect(tilapia.isAgingAlert).toBe(true);

    const pulpo = bootstrap.products.find((p) => p.name.includes('Pulpo'))!;
    expect(pulpo.isLowStockAlert).toBe(true);

    // Rejects invalid RPC arguments via Zod
    await expect(
      dispatchPosMethod(runtime, 'setCartPriceList', [bootstrap.carts[0]!.id, 'invalid_list']),
    ).rejects.toThrow();
  });
});

