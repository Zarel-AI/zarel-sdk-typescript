// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * `send` answers `202` once the turn kept the message, and the reply is read when the turn
 * settles. `conversation.settled` waits on the settle's announcement on the event stream, reading the
 * answer's turn alone, and reads every `intervalMs` only while the stream is down, so no request has
 * to outlast the turn and no read is spent while nothing happened.
 */
import { Zarel } from '../src/client';
import { isTurnAccepted, type ConversationTurnAccepted } from '../src/types/conversation';
import { ZarelTimeoutError } from '../src/errors';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

const ACCEPTED: ConversationTurnAccepted = { session_key: 'cs_1', conversation_turn_seq: 3, turn_number: 4, state: 'pending' };

const STREAM = '/runtime/events/stream';

const urlOf = (input: string | URL | Request): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);

const isStream = (input: string | URL | Request): boolean => urlOf(input).endsWith(STREAM);

function ok(body: unknown): Response {
    return { ok: true, status: 200, json: () => Promise.resolve(body), headers: new Headers() } as Response;
}

/** An event stream that stays open, which a test announces frames on. */
function openStream(): { response: Response; announce: (frame: string) => void } {
    let push: (frame: string) => void = () => {};
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
        start(controller): void {
            push = (frame): void => controller.enqueue(enc.encode(frame));
        },
    });
    return { response: { ok: true, status: 200, body, headers: new Headers() } as Response, announce: (frame) => push(frame) };
}

/** A stream that is down: every connect answers 503, which the stream retries. */
const downStream = (): Response => ({ ok: false, status: 503, json: () => Promise.resolve({}), headers: new Headers() } as Response);

/** A fetch whose REST reads answer `bodies` in turn, and whose stream answers `stream()`. */
function answering(stream: () => Response, ...bodies: unknown[]): MockFetch {
    const queue = [...bodies];
    return jest.fn(async (input) => {
        if (isStream(input)) return stream();
        const next = queue.length > 1 ? queue.shift() : queue[0];
        return ok(next);
    });
}

const restCalls = (fetchFn: MockFetch): string[] => fetchFn.mock.calls.map(([input]) => urlOf(input)).filter((url) => !url.endsWith(STREAM));

function zarelOver(fetchFn: MockFetch): Zarel {
    return new Zarel({
        runtimeToken: 't', contractToken: 't',
        runtimeBaseUrl: 'https://api.test.com/v1', contractBaseUrl: 'https://api.test.com/v1',
        maxRetries: 0, fetch: fetchFn,
    });
}

const turn = (state: string, extra: Record<string, unknown> = {}): unknown => ({
    success: true,
    data: { session_key: 'cs_1', turn_number: 4, role: 'assistant', content: state === 'pending' ? '' : 'done', state, created_at: '2026-11-14T00:00:00.000Z', ...extra },
});

const settledFrame = (turnNumber: number): string =>
    `event: conversation.turn_created\ndata: ${JSON.stringify({
        entity: 'conversation/turns', record_id: `cs_1#${turnNumber}`, timestamp: '2026-11-14T00:00:00.000Z',
        payload: { session_key: 'cs_1', turn_number: turnNumber, role: 'assistant', state: 'answered' },
    })}\n\n`;

const tick = (ms = 10): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('a turn answered 202 is waited for', () => {
    it('with the stream up, reads the turn on the stream\'s announcement of its settle, and only then', async () => {
        const stream = openStream();
        const pending = { id: 'c1', scope: 'action', prompt: 'Sure?', code: 'K7' };
        const fetchFn = answering(() => stream.response, turn('pending'), turn('pending'), turn('answered', { pending_confirmation: pending }));
        // A poll would read many times in this window: the stream is up, so nothing is read until it speaks.
        const waiting = zarelOver(fetchFn).runtime.conversation.settled(ACCEPTED, { intervalMs: 1 });
        await tick(50);
        const beforeAnnouncement = restCalls(fetchFn).length;
        // The open is a read to catch up on, and then the wait sleeps.
        expect(beforeAnnouncement).toBeLessThanOrEqual(2);
        stream.announce(settledFrame(3)); // another turn's settle: no read
        await tick(30);
        expect(restCalls(fetchFn)).toHaveLength(beforeAnnouncement);
        stream.announce(settledFrame(4));
        const settled = await waiting;

        expect(settled).toEqual({ turn: expect.objectContaining({ turn_number: 4, state: 'answered', content: 'done', pending_confirmation: pending }) });
        // Only the turn is read, never the whole session.
        expect(restCalls(fetchFn).every((url) => url.endsWith('/runtime/conversation/sessions/cs_1/turns/4'))).toBe(true);
    });

    it('with the stream down, reads the turn every interval until it is no longer pending', async () => {
        const fetchFn = answering(downStream, turn('pending'), turn('pending'), turn('answered'));
        const settled = await zarelOver(fetchFn).runtime.conversation.settled(ACCEPTED, { intervalMs: 1 });

        expect(settled).toEqual({ turn: expect.objectContaining({ turn_number: 4, state: 'answered' }) });
        expect(restCalls(fetchFn)).toHaveLength(3);
    });

    it('when the stream drops, reads on the interval again until it is back', async () => {
        // The stream opens, its connection ends, and every reconnect after that is refused for now.
        let connects = 0;
        const dropping = (): Response => {
            connects += 1;
            if (connects > 1) return downStream();
            const body = new ReadableStream<Uint8Array>({ start(controller): void { setTimeout(() => controller.close(), 20); } });
            return { ok: true, status: 200, body, headers: new Headers() } as Response;
        };
        const fetchFn = answering(dropping, turn('pending'), turn('pending'), turn('pending'), turn('answered'));
        const settled = await zarelOver(fetchFn).runtime.conversation.settled(ACCEPTED, { intervalMs: 5, timeoutMs: 2_000 });

        expect(settled).toEqual({ turn: expect.objectContaining({ state: 'answered' }) });
    });

    it('answers a failed turn with its refusal\'s code', async () => {
        const fetchFn = answering(downStream, turn('failed', { failure_code: 'MODEL_UNAVAILABLE' }));
        const settled = await zarelOver(fetchFn).runtime.conversation.settled(ACCEPTED, { intervalMs: 1 });

        expect(settled).toEqual({ turn: expect.objectContaining({ state: 'failed', failure_code: 'MODEL_UNAVAILABLE' }) });
    });

    it('gives up after its timeout with ZarelTimeoutError, and the turn is not touched', async () => {
        const fetchFn = answering(downStream, turn('pending'));
        await expect(zarelOver(fetchFn).runtime.conversation.settled(ACCEPTED, { intervalMs: 5, timeoutMs: 20 }))
            .rejects.toBeInstanceOf(ZarelTimeoutError);
        // Only reads were sent.
        expect(fetchFn.mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true);
    });

    it('stops when its signal is aborted, and closes the stream it opened', async () => {
        const stream = openStream();
        const fetchFn = answering(() => stream.response, turn('pending'));
        const controller = new AbortController();
        const waiting = zarelOver(fetchFn).runtime.conversation.settled(ACCEPTED, { intervalMs: 10_000, signal: controller.signal });
        await tick();
        controller.abort();
        await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
        const streamCall = fetchFn.mock.calls.find(([input]) => isStream(input));
        expect(streamCall?.[1]?.signal?.aborted).toBe(true);
    });
});

describe('ask', () => {
    it('answers a reply as it is, with one request', async () => {
        const fetchFn = answering(downStream, { success: true, message: 'ok' });
        expect(await zarelOver(fetchFn).runtime.conversation.ask({ message: 'hi', session_key: 'cs_1' })).toEqual({ success: true, message: 'ok' });
        expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('waits for a 202 to settle, and answers it with what it settled as', async () => {
        const fetchFn = answering(downStream, ACCEPTED, turn('answered'));
        const asked = await zarelOver(fetchFn).runtime.conversation.ask({ message: 'hi', session_key: 'cs_1' }, { intervalMs: 1 });
        expect(asked).toEqual({ accepted: ACCEPTED, turn: expect.objectContaining({ state: 'answered', content: 'done' }) });
        expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('POST');
    });
});

describe('isTurnAccepted', () => {
    it('tells a 202 from a reply and from a duplicate delivery', () => {
        expect(isTurnAccepted(ACCEPTED)).toBe(true);
        expect(isTurnAccepted({ success: true, message: 'hi' })).toBe(false);
        expect(isTurnAccepted({ success: true, deduplicated: true })).toBe(false);
    });
});
