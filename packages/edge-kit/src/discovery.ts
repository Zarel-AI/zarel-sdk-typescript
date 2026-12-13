// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Directive discovery: how an edge learns there is something to claim. The stream is
 * LIVENESS only — a frame says "look", never what — and the claimable list is the durable path, so a frame
 * lost (a NOTIFY dropped, a reconnect gap, a restart) loses nothing: the list is read on boot, on every
 * (re)connect, on every frame, and on a fixed interval besides.
 *
 * Passes never overlap: a trigger that arrives while one runs is remembered and answered by exactly one more
 * pass after it, so a burst of frames costs two reads, not one per frame.
 */

/** What closes an open stream. */
export interface StreamHandle {
    close(): void;
}

/** The slice of an SDK resource (the payments directives, the channels directives) discovery reads: a durable list and a liveness stream. */
export interface DirectiveSource<D> {
    list(): Promise<{ directives: D[] }>;
    stream(
        onDirective: () => void,
        options: { onError?: (err: unknown) => void; onOpen?: () => void },
    ): StreamHandle;
}

/** Where a fault arose; the edge's logger decides what to print, discovery never throws into the stream. */
export type DiscoveryFault = 'list' | 'handle' | 'stream';

export interface DirectiveDiscoveryOptions<D> {
    readonly source: DirectiveSource<D>;
    /** Called with every non-empty claimable list; resolves when the batch has been taken up. */
    readonly onDirectives: (directives: readonly D[]) => Promise<void>;
    readonly onFault: (fault: DiscoveryFault, error: unknown) => void;
    /** The durable path's period: the list is read at least this often whatever the stream says. */
    readonly listIntervalMs: number;
    /** How long to wait before reopening a stream that ended terminally. */
    readonly reopenDelayMs: number;
}

export class DirectiveDiscovery<D> {
    private stream: StreamHandle | undefined;
    private timer: ReturnType<typeof setInterval> | undefined;
    private reopen: ReturnType<typeof setTimeout> | undefined;
    private running = false;
    private stopped = true;
    private again = false;

    constructor(private readonly options: DirectiveDiscoveryOptions<D>) {}

    start(): void {
        if (!this.stopped) return;
        this.stopped = false;
        this.openStream();
        this.timer = setInterval(() => { void this.trigger(); }, this.options.listIntervalMs);
        void this.trigger();
    }

    stop(): void {
        this.stopped = true;
        this.stream?.close();
        this.stream = undefined;
        if (this.timer) clearInterval(this.timer);
        if (this.reopen) clearTimeout(this.reopen);
        this.timer = undefined;
        this.reopen = undefined;
    }

    /** Ask for a pass now: runs one when none is running and resolves when the passes it owes are done; while one runs it only notes another is owed and returns. Public so a caller can drive one deterministically. */
    async trigger(): Promise<void> {
        if (this.running) {
            this.again = true;
            return;
        }
        this.running = true;
        try {
            do {
                this.again = false;
                await this.pass();
            } while (this.again && !this.stopped);
        } finally {
            this.running = false;
        }
    }

    private async pass(): Promise<void> {
        let directives: D[];
        try {
            directives = (await this.options.source.list()).directives;
        } catch (error) {
            this.options.onFault('list', error);
            return;
        }
        if (directives.length === 0 || this.stopped) return;
        try {
            await this.options.onDirectives(directives);
        } catch (error) {
            this.options.onFault('handle', error);
        }
    }

    private openStream(): void {
        this.stream = this.options.source.stream(
            () => { void this.trigger(); },
            {
                // A (re)connect may follow a gap, so it is a reason to read the list.
                onOpen: () => { void this.trigger(); },
                onError: (error) => {
                    this.options.onFault('stream', error);
                    this.stream = undefined;
                    if (this.stopped) return;
                    this.reopen = setTimeout(() => {
                        this.reopen = undefined;
                        if (!this.stopped) this.openStream();
                    }, this.options.reopenDelayMs);
                },
            },
        );
    }
}
