// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// The ONE wait for a conversation turn answered `202` to settle, for both planes.
//
// A plane configures it with where its turn is read and where its stream announces a settle; the loop, its
// timing and its stream handling live here once. `runtime.conversation.settled` and
// `contract.assistant.settled` are this function over their own paths, never a second copy.

import { isConversationTurnCreatedEvent, type EventStreamHandle, type EventStreamHandlers, type EventStreamOptions } from '../types/events-stream';
import { ZarelTimeoutError } from '../errors';
import { sleepWithSignal } from './fetch-client';

/** How a wait for a turn answered `202` goes: the cadence while the stream is down, the give-up, and the signal. */
export interface SettleTiming {
    /**
     * How long between two reads of the answer while the event stream is down. While it is up the
     * wait reads only when the stream announces the turn settled, or reconnects. Default 1 s.
     */
    readonly intervalMs?: number;
    /** How long to wait for it before throwing `ZarelTimeoutError`. Default 15 minutes. */
    readonly timeoutMs?: number;
    /** Stops the wait, rejecting with an `AbortError`, as an aborted request does. */
    readonly signal?: AbortSignal;
}

/** The turn a wait is for, and where a plane reads it and hears its settle. */
export interface SettleTarget<Turn extends { readonly state: string }> {
    readonly sessionKey: string;
    readonly turnNumber: number;
    /** Read the turn once: its own short request, so no single call has to outlast the turn. */
    readonly read: (signal: AbortSignal | undefined) => Promise<Turn>;
    /** Open the plane's stream of settled-turn announcements. */
    readonly openStream: (handlers: EventStreamHandlers, options: EventStreamOptions) => EventStreamHandle;
}

const SETTLE_INTERVAL_MS = 1_000;
/**
 * A turn may take several provider attempts of up to two minutes each, so the wait outlasts any one
 * of them by far; the turn is never lost to it, only this caller's wait.
 */
const SETTLE_TIMEOUT_MS = 15 * 60_000;
/**
 * How often a wait reads the turn while the event stream is up and has announced nothing: a connection
 * can die without a word, and a lost announcement would otherwise hold the wait until its timeout.
 */
const SETTLE_STREAM_UP_READ_MS = 30_000;

function abortError(): Error {
    const error = new Error('Request aborted');
    error.name = 'AbortError';
    return error;
}

/**
 * What a settling turn's wait hears from the event stream: whether the stream is up, and whether
 * anything worth a read happened since the last one — the turn's settle announced, or a (re)connect,
 * after which nothing missed while the stream was down is replayed.
 */
class SettleAnnouncements {
    up = false;
    private heard = false;
    private wake: (() => void) | undefined;

    constructor(private readonly sessionKey: string, private readonly turnNumber: number) {}

    readonly handlers: EventStreamHandlers = {
        onOpen: () => { this.up = true; this.ring(); },
        onDrop: () => { this.up = false; this.ring(); },
        onError: () => { this.up = false; this.ring(); },
        onEvent: (event) => {
            if (!isConversationTurnCreatedEvent(event)) return;
            const { session_key: sessionKey, turn_number: turnNumber } = event.data.payload;
            if (sessionKey === this.sessionKey && turnNumber === this.turnNumber) this.ring();
        },
    };

    /** A read starts: what it will see needs no second one. */
    reading(): void {
        this.heard = false;
    }

    /** Wait `ms`, or until something worth a read is heard; rejects with an `AbortError` once `signal` aborts. */
    async next(ms: number, signal: AbortSignal | undefined): Promise<void> {
        if (this.heard) return;
        if (signal?.aborted === true) throw abortError();
        const nap = new AbortController();
        const onAbort = (): void => nap.abort();
        signal?.addEventListener('abort', onAbort, { once: true });
        this.wake = (): void => nap.abort();
        try {
            await sleepWithSignal(ms, nap.signal);
        } catch (error) {
            if (signal?.aborted) throw error;
        } finally {
            this.wake = undefined;
            signal?.removeEventListener('abort', onAbort);
        }
    }

    private ring(): void {
        this.heard = true;
        this.wake?.();
    }
}

/**
 * Wait for a turn answered `202` to settle, and answer its stored turn.
 *
 * It waits on the settle's announcement: the stream's `conversation.turn_created` of this turn, and a
 * (re)connect, after which it reads once to catch up, since the server replays nothing. While the stream is
 * down it reads every `intervalMs`, and while it is up at least every 30 s, since a connection can die without
 * saying so. Giving up — the timeout, or the signal — ends only this wait: the turn goes on, and settles in
 * the session.
 */
export async function awaitSettled<Turn extends { readonly state: string }>(
    target: SettleTarget<Turn>,
    timing: SettleTiming | undefined,
): Promise<Turn> {
    const intervalMs = timing?.intervalMs ?? SETTLE_INTERVAL_MS;
    const timeoutMs = timing?.timeoutMs ?? SETTLE_TIMEOUT_MS;
    const signal = timing?.signal;
    const deadline = Date.now() + timeoutMs;
    // A turn that settled before the wait began needs no stream.
    const first = await target.read(signal);
    if (first.state !== 'pending') return first;
    const announcements = new SettleAnnouncements(target.sessionKey, target.turnNumber);
    const stream = target.openStream(announcements.handlers, signal ? { signal } : {});
    try {
        for (;;) {
            const left = deadline - Date.now();
            if (left <= 0) throw new ZarelTimeoutError(timeoutMs);
            // Up, a connection can still die without saying so, or an announcement be lost: the wait
            // reads at least every `SETTLE_STREAM_UP_READ_MS` all the same.
            await announcements.next(Math.min(announcements.up ? SETTLE_STREAM_UP_READ_MS : intervalMs, left), signal);
            announcements.reading();
            const turn = await target.read(signal);
            if (turn.state !== 'pending') return turn;
        }
    } finally {
        stream.close();
    }
}
