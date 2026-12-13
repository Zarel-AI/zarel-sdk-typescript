// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { DirectiveDiscovery, type DirectiveSource, type DiscoveryFault } from '../src/discovery';

interface ClaimableDirective {
    readonly id: string;
}

const directive = (id: string): ClaimableDirective => ({ id });

interface Harness {
    readonly discovery: DirectiveDiscovery<ClaimableDirective>;
    readonly seen: string[][];
    readonly faults: Array<[DiscoveryFault, unknown]>;
    readonly list: jest.Mock;
    readonly close: jest.Mock;
    readonly opens: () => number;
    frame(): void;
    open(): void;
    fail(error: unknown): void;
}

function harness(lists: Array<ClaimableDirective[] | Error> = [[directive('d1')]], handle: (d: readonly ClaimableDirective[]) => Promise<void> = async () => undefined): Harness {
    const seen: string[][] = [];
    const faults: Array<[DiscoveryFault, unknown]> = [];
    let onDirective = (): void => undefined;
    let onOpen = (): void => undefined;
    let onError: (e: unknown) => void = () => undefined;
    let opened = 0;
    const close = jest.fn();
    let n = 0;
    const list = jest.fn(async () => {
        const next = lists[Math.min(n++, lists.length - 1)]!;
        if (next instanceof Error) throw next;
        return { directives: next };
    });
    const source: DirectiveSource<ClaimableDirective> = {
        list,
        stream: (cb, o): { close: jest.Mock } => {
            opened++;
            onDirective = (): void => cb();
            onOpen = o.onOpen ?? onOpen;
            onError = o.onError ?? onError;
            return { close };
        },
    };
    const discovery = new DirectiveDiscovery({
        source,
        onDirectives: async (d): Promise<void> => { seen.push(d.map((x) => x.id)); await handle(d); },
        onFault: (f, e): void => { faults.push([f, e]); },
        listIntervalMs: 30_000,
        reopenDelayMs: 5_000,
    });
    return { discovery, seen, faults, list, close, opens: () => opened, frame: () => onDirective(), open: () => onOpen(), fail: (e) => onError(e) };
}

const flush = async (): Promise<void> => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe('directive discovery', () => {
    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });

    it('reads the list on boot, and hands over what is claimable', async () => {
        const h = harness();
        h.discovery.start();
        await flush();
        expect(h.seen).toEqual([['d1']]);
        h.discovery.stop();
    });

    it('a frame, a (re)connect and the interval each read the list: a lost frame loses nothing', async () => {
        const h = harness();
        h.discovery.start();
        await flush();
        h.frame(); await flush();
        h.open(); await flush();
        jest.advanceTimersByTime(30_000); await flush();
        expect(h.list).toHaveBeenCalledTimes(4);
        h.discovery.stop();
    });

    it('a burst of frames during a pass costs one more pass, never one per frame', async () => {
        let release: () => void = () => undefined;
        const gate = new Promise<void>((r) => { release = r; });
        const h = harness([[directive('d1')]], () => gate);
        h.discovery.start();
        await flush();
        for (let i = 0; i < 20; i++) h.frame();
        release();
        await flush();
        expect(h.list).toHaveBeenCalledTimes(2);
        h.discovery.stop();
    });

    it('an empty list hands nothing over', async () => {
        const h = harness([[]]);
        h.discovery.start();
        await flush();
        expect(h.seen).toEqual([]);
        h.discovery.stop();
    });

    it('a failed read or a failed handover is a fault and the next trigger still reads', async () => {
        const h = harness([new Error('503'), [directive('d2')]], async () => { throw new Error('boom'); });
        h.discovery.start();
        await flush();
        h.frame(); await flush();
        expect(h.faults.map(([f]) => f)).toEqual(['list', 'handle']);
        expect(h.seen).toEqual([['d2']]);
        h.discovery.stop();
    });

    it('a stream that ended terminally is reopened after the delay, and stop closes it for good', async () => {
        const h = harness();
        h.discovery.start();
        await flush();
        h.fail(new Error('401'));
        expect(h.faults.at(-1)?.[0]).toBe('stream');
        jest.advanceTimersByTime(5_000);
        expect(h.opens()).toBe(2);
        h.discovery.stop();
        expect(h.close).toHaveBeenCalled();
        h.fail(new Error('late'));
        jest.advanceTimersByTime(10_000);
        expect(h.opens()).toBe(2);
    });
});
