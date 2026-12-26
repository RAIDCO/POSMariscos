import { describe, expect, it } from 'vitest';
import type { PosBootstrapData } from '../src/application/ipc-contract';
import { METHOD_ACCESS } from '../src/application/rpc-client';
import { createPosRuntime, dispatchPosMethod } from '../src/main/dispatcher';
import { createStore } from './helpers';

function shop() {
  const runtime = createPosRuntime(':memory:');
  const call = <T>(method: string, ...args: unknown[]) =>
    dispatchPosMethod(runtime, method, args) as Promise<T>;
  const state = async () => (await call<PosBootstrapData>('bootstrap')).owner;
  return { ...runtime, call, state };
}

const methods = Object.entries(METHOD_ACCESS);
const ownerMethods = methods.filter(([, who]) => who === 'owner').map(([name]) => name);

/** The message it was refused with, or null when it went through. */
const refusal = (request: Promise<unknown>) =>
  request.then(() => null, (err: Error) => err.message);

describe("The owner's door", () => {
  it('starts closed: selling works, and every single owner request is refused', async () => {
    const { call, state } = shop();
    expect(await state()).toEqual({ inside: false, factoryPin: false });
    expect(ownerMethods.length).toBeGreaterThan(20);
    for (const name of ownerMethods) expect(await refusal(call(name)), name).toMatch('Only the owner');

    const { carts, products, workers } = await call<PosBootstrapData>('bootstrap');
    const cart = await call<{ totalCents: number }>('upsertCartItem', carts[0]!.id, products[0]!.id, null, 1000);
    const payments = [{ method: 'cash', amountCents: cart.totalCents }];
    await call('completeSale', { cartId: carts[0]!.id, payments, printReceipt: false });
    expect(await refusal(call('addCashMovement', { direction: 'out', amountCents: 1, concept: 'x', workerId: workers[0]!.id }))).toMatch('Only the owner');
  });

  it('opens with the passcode for everything at once, and closes again', async () => {
    const { call, state } = shop();
    await call('enterAsOwner', '1234');
    expect(await state()).toEqual({ inside: true, factoryPin: true });
    // Some complain about missing data, but nobody is turned away, and none was left without code.
    for (const [name] of methods) {
      if (name === 'leaveOwner') continue;
      expect(await refusal(call(name)) ?? '', name).not.toMatch(/Only the owner|Unknown/);
    }
    await call('leaveOwner');
    expect(await state()).toEqual({ inside: false, factoryPin: false });
    expect(await refusal(call('listPrinters'))).toMatch('Only the owner');
  });

  it('locks after five wrong attempts, even for the right one, and never writes them down', async () => {
    const { call, state, service } = shop();
    for (let i = 0; i < 5; i++) await expect(call('enterAsOwner', '0000')).rejects.toThrow();
    await expect(call('enterAsOwner', '1234')).rejects.toThrow('locked');
    expect((await state()).inside).toBe(false);
    const written = JSON.stringify(service.listAuditLogs());
    expect(written).toContain('enter_as_owner:denied_invalid_pin');
    expect(written).not.toMatch(/"0000"|"1234"/);
  });

  it('changes the passcode only with the current one, and says while it is still the first', async () => {
    const { call, state } = shop();
    await call('enterAsOwner', '1234');
    expect(await call('changeManagerPin', '0000', '5678')).toBe(false);
    await expect(call('changeManagerPin', '1234', '12')).rejects.toThrow();
    expect(await call('changeManagerPin', '1234', '5678')).toBe(true);
    expect(await state()).toEqual({ inside: true, factoryPin: false });
    await call('leaveOwner');
    await expect(call('enterAsOwner', '1234')).rejects.toThrow('Invalid');
    await call('enterAsOwner', '5678');
    expect(await state()).toEqual({ inside: true, factoryPin: false });
  });

  it('lets the counter give a special price with the passcode, without opening the door', () => {
    const { guard, service, cart, worker, addProduct } = createStore();
    const line = service.upsertCartItem(cart.id, addProduct().id, null, 1000).items[0]!;
    const price = (pin?: string) =>
      service.setCartItemPriceOverride(line.id, 15_000, worker.id, pin).totalCents;
    expect(() => price()).toThrow('required');
    expect(price('1234')).toBe(15_000);
    expect(guard.owner.inside).toBe(false);
    guard.enter('1234');
    expect(price()).toBe(15_000);
  });
});
