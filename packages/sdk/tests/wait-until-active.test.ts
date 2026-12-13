// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { waitUntilActive, ZarelAPIError, ZarelEnvironmentFailedError, ZarelTimeoutError } from '../src';

const answer = (state: string, status = 200): Response =>
    new Response(JSON.stringify({ success: true, data: { id: 7, state, tenant_name: 'acme' } }), { status });

function harness(answers: Array<Response | Error>): { fetch: typeof fetch; calls: string[]; sleeps: number[]; clock: () => number; sleep: (ms: number) => Promise<void> } {
    const calls: string[] = [];
    const sleeps: number[] = [];
    let t = 0;
    return {
        calls, sleeps,
        fetch: (async (url: string) => {
            calls.push(url);
            const next = answers.shift();
            if (next === undefined) throw new Error('no more answers');
            if (next instanceof Error) throw next;
            return next;
        }) as unknown as typeof fetch,
        clock: (): number => t,
        sleep: async (ms: number): Promise<void> => { sleeps.push(ms); t += ms; },
    };
}

describe('waitUntilActive', () => {
    it('resolves on active, backing off between reads and resolving a relative URL against baseUrl', async () => {
        const h = harness([answer('requested'), answer('provisioning'), answer('provisioning'), answer('active')]);
        const status = await waitUntilActive('/public/environments/7', {
            baseUrl: 'https://gw.example', headers: { Authorization: 'Bearer t' }, fetch: h.fetch, sleep: h.sleep, now: h.clock,
            initialDelayMs: 100, maxDelayMs: 300,
        });
        expect(status).toEqual({ id: 7, state: 'active', tenant_name: 'acme' });
        expect(h.calls).toEqual(Array(4).fill('https://gw.example/public/environments/7'));
        expect(h.sleeps).toEqual([100, 200, 300]);
    });

    it('rejects with a typed error when the environment failed', async () => {
        const h = harness([answer('provisioning'), answer('failed')]);
        const failure = await waitUntilActive('https://gw/e/7', { fetch: h.fetch, sleep: h.sleep, now: h.clock }).catch((e: unknown) => e);
        expect(failure).toBeInstanceOf(ZarelEnvironmentFailedError);
        expect((failure as ZarelEnvironmentFailedError).environmentId).toBe(7);
    });

    it('rejects with a timeout when the environment never becomes active', async () => {
        const h = harness(Array.from({ length: 50 }, () => answer('provisioning')));
        const failure = await waitUntilActive('https://gw/e/7', { fetch: h.fetch, sleep: h.sleep, now: h.clock, timeoutMs: 1_000, initialDelayMs: 250, maxDelayMs: 250 }).catch((e: unknown) => e);
        expect(failure).toBeInstanceOf(ZarelTimeoutError);
        expect((failure as ZarelTimeoutError).timeoutMs).toBe(1_000);
    });

    it('reads again after a 5xx or a network failure, and refuses on a 403', async () => {
        const again = harness([answer('x', 503), new Error('reset'), answer('active')]);
        await expect(waitUntilActive('https://gw/e/7', { fetch: again.fetch, sleep: again.sleep, now: again.clock })).resolves.toMatchObject({ state: 'active' });
        const refused = harness([answer('x', 403)]);
        await expect(waitUntilActive('https://gw/e/7', { fetch: refused.fetch, sleep: refused.sleep, now: refused.clock })).rejects.toBeInstanceOf(ZarelAPIError);
    });
});
