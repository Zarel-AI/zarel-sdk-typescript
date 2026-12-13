// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Which scopes (`(tenant, service)` pairs, `(tenant, channel)` pairs) an edge serves, kept equal to what custody holds a credential for.
 * The list is re-read on an interval and diffed: a pair that appeared is started, one that is gone is
 * stopped, one that stays is left running. A failed read changes nothing, so a custody that is briefly down stops no
 * pair that was being served.
 *
 * Reads never overlap: a pass that is still running when the next tick arrives is the one that counts.
 */

export interface RunningPair {
    stop(): void;
}

export interface PairSupervisorOptions<S> {
    readonly scopes: () => Promise<readonly S[]>;
    /** The identity of a scope: two scopes with one key are one scope. */
    readonly keyOf: (scope: S) => string;
    /** Starts serving one pair; may throw, which leaves the pair unserved until the next read. */
    readonly start: (pair: S) => RunningPair;
    readonly onFault: (at: 'scopes' | 'start' | 'stop', error: unknown) => void;
    readonly intervalMs: number;
}

export class PairSupervisor<S> {
    private readonly running = new Map<string, RunningPair>();
    private timer: ReturnType<typeof setInterval> | undefined;
    private reading = false;

    constructor(private readonly options: PairSupervisorOptions<S>) {}

    start(): void {
        if (this.timer !== undefined) return;
        this.timer = setInterval(() => { void this.refresh(); }, this.options.intervalMs);
        void this.refresh();
    }

    stop(): void {
        if (this.timer !== undefined) clearInterval(this.timer);
        this.timer = undefined;
        for (const key of [...this.running.keys()]) this.drop(key);
    }

    /** The pairs being served now. */
    served(): readonly string[] {
        return [...this.running.keys()];
    }

    /** Read custody's list and make the running set equal to it. Public so a caller can drive one deterministically. */
    async refresh(): Promise<void> {
        if (this.reading) return;
        this.reading = true;
        try {
            let pairs: readonly S[];
            try {
                pairs = await this.options.scopes();
            } catch (error) {
                this.options.onFault('scopes', error);
                return;
            }
            // `stop()` may have run while the read was out: nothing is started after it.
            if (this.timer === undefined) return;
            const wanted = new Map(pairs.map((pair) => [this.options.keyOf(pair), pair]));
            for (const key of [...this.running.keys()]) if (!wanted.has(key)) this.drop(key);
            for (const [key, pair] of wanted) {
                if (this.running.has(key)) continue;
                try {
                    this.running.set(key, this.options.start(pair));
                } catch (error) {
                    this.options.onFault('start', error);
                }
            }
        } finally {
            this.reading = false;
        }
    }

    private drop(key: string): void {
        const pair = this.running.get(key);
        this.running.delete(key);
        try {
            pair?.stop();
        } catch (error) {
            this.options.onFault('stop', error);
        }
    }
}
