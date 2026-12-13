// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { PairSupervisor } from '../src/pair-supervisor';

interface Harness {
    readonly supervisor: PairSupervisor<EdgeScope>;
    readonly events: string[];
    readonly faults: string[];
    readonly set: (next: readonly EdgeScope[] | Error) => void;
}

interface EdgeScope {
    readonly tenant: string;
    readonly service: string;
}
const pairKey = (pair: EdgeScope): string => `${pair.tenant}/${pair.service}`;

const A: EdgeScope = { tenant: 'acme', service: 'cobros' };
const B: EdgeScope = { tenant: 'beta', service: 'pagos' };

function harness(initial: readonly EdgeScope[]): Harness {
    let listed: readonly EdgeScope[] | Error = initial;
    const events: string[] = [];
    const faults: string[] = [];
    const supervisor = new PairSupervisor<EdgeScope>({
        keyOf: pairKey,
        scopes: async (): Promise<readonly EdgeScope[]> => { if (listed instanceof Error) throw listed; return listed; },
        start: (pair): { stop: () => void } => { events.push(`start ${pairKey(pair)}`); return { stop: (): void => { events.push(`stop ${pairKey(pair)}`); } }; },
        onFault: (at): void => { faults.push(at); },
        intervalMs: 3_600_000,
    });
    return { supervisor, events, faults, set: (next: readonly EdgeScope[] | Error): void => { listed = next; } };
}

describe('the edge serves exactly the pairs custody holds a credential for', () => {
    it('starts a pair that appears, leaves one that stays and stops one that is gone', async () => {
        const h = harness([A]);
        h.supervisor.start();
        await h.supervisor.refresh();
        h.set([A, B]);
        await h.supervisor.refresh();
        h.set([B]);
        await h.supervisor.refresh();
        expect(h.events).toEqual(['start acme/cobros', 'start beta/pagos', 'stop acme/cobros']);
        h.supervisor.stop();
        expect(h.events.at(-1)).toBe('stop beta/pagos');
        expect(h.supervisor.served()).toEqual([]);
    });

    it('a failed read changes nothing: a custody briefly down stops no pair being served', async () => {
        const h = harness([A]);
        h.supervisor.start();
        await h.supervisor.refresh();
        h.set(new Error('down'));
        await h.supervisor.refresh();
        expect(h.faults).toEqual(['scopes']);
        expect(h.supervisor.served()).toEqual(['acme/cobros']);
        h.supervisor.stop();
    });

    it('a pair whose start throws is retried by the next read, and stop() leaves nothing started after it', async () => {
        let fail = true;
        const faults: string[] = [];
        const supervisor = new PairSupervisor<EdgeScope>({
            keyOf: pairKey,
            scopes: async (): Promise<readonly EdgeScope[]> => [A],
            start: (): { stop: () => void } => { if (fail) throw new Error('boom'); return { stop: (): void => undefined }; },
            onFault: (at): void => { faults.push(at); },
            intervalMs: 3_600_000,
        });
        supervisor.start();
        await supervisor.refresh();
        expect(supervisor.served()).toEqual([]);
        fail = false;
        await supervisor.refresh();
        expect(supervisor.served()).toEqual(['acme/cobros']);
        expect(faults).toContain('start');
        supervisor.stop();
        await supervisor.refresh();
        expect(supervisor.served()).toEqual([]);
    });
});
