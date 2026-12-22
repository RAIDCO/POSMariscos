import { describe, expect, it } from 'vitest';
import type { PosBootstrapData } from '../src/application/ipc-contract';
import { createPosRuntime, dispatchPosMethod } from '../src/main/dispatcher';

describe('Zod IPC Dispatcher & Seeded Mariscos Database', () => {
  it('bootstraps 4 worker tabs, seeded mariscos catalog, fridges, and validates RPC arguments with Zod', async () => {
    const runtime = createPosRuntime(':memory:');

    const bootstrap = (await dispatchPosMethod(runtime, 'bootstrap', [])) as PosBootstrapData;
    expect(bootstrap.workers.map((w) => w.name)).toEqual(['Mari', 'Don Pepe', 'Juan', 'Caja 4']);
    expect(bootstrap.carts).toHaveLength(4);
    expect(bootstrap.products.length).toBeGreaterThanOrEqual(8);

    // Every purchase shows up in the log by itself, with its date; nothing warns about age.
    const tilapia = bootstrap.products.find((p) => p.name.includes('Tilapia'))!;
    expect(tilapia.fridgeName).toBe('Refri 2');
    expect(tilapia).not.toHaveProperty('isAgingAlert');
    const entry = bootstrap.stockMovements.find((m) => m.productId === tilapia.id)!;
    expect(entry).toMatchObject({ kind: 'purchase', qtyMilli: 18000, at: tilapia.lastEntryAt });
    expect(bootstrap.demoData.present).toBe(true);

    const pulpo = bootstrap.products.find((p) => p.name.includes('Pulpo'))!;
    expect(pulpo.isLowStockAlert).toBe(true);

    await expect(dispatchPosMethod(runtime, 'constructor', [])).rejects.toThrow('Unknown');

    // Rejects invalid RPC arguments via Zod
    await expect(
      dispatchPosMethod(runtime, 'setCartPriceList', [bootstrap.carts[0]!.id, 'invalid_list']),
    ).rejects.toThrow();
  });
});

