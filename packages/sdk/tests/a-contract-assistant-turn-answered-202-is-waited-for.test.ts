// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The contract assistant's `send` answers `202`, and `contract.assistant.settled` is the SAME wait the
 * runtime's is (`_internal/settle.ts`), over the contract paths: the stream at `/contract/assistant/events/stream`
 * and the session's turns read at `/contract/assistant/conversation/sessions/{key}/turns`.
 */
import { Zarel } from '../src/client';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

const ACCEPTED = { session_key: 'cs_1', conversation_turn_seq: 3, turn_number: 4, state: 'pending' } as const;
const STREAM = '/contract/assistant/events/stream';
const TURNS = '/contract/assistant/conversation/sessions/cs_1/turns';

const urlOf = (input: string | URL | Request): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);

const ok = (body: unknown): Response => ({ ok: true, status: 200, json: () => Promise.resolve(body), headers: new Headers() } as Response);
const downStream = (): Response => ({ ok: false, status: 503, json: () => Promise.resolve({}), headers: new Headers() } as Response);

const turns = (state: string, extra: Record<string, unknown> = {}): unknown => ({
    success: true,
    data: [
        { session_key: 'cs_1', turn_number: 3, role: 'user', content: 'add a field', state: 'answered', created_at: '2026-11-21T00:00:00.000Z' },
        { session_key: 'cs_1', turn_number: 4, role: 'assistant', content: state === 'pending' ? '' : 'Staged.', state, created_at: '2026-11-21T00:00:01.000Z', ...extra },
    ],
});

function answering(...bodies: unknown[]): MockFetch {
    const queue = [...bodies];
    return jest.fn(async (input) => {
        const url = urlOf(input);
        if (url.endsWith(STREAM)) return downStream();
        if (url.endsWith('/conversation/send')) return ok({ success: true, data: ACCEPTED });
        return ok(queue.length > 1 ? queue.shift() : queue[0]);
    });
}

const zarelOver = (fetchFn: MockFetch): Zarel => new Zarel({
    runtimeToken: 't', contractToken: 't',
    runtimeBaseUrl: 'https://api.test.com/v1', contractBaseUrl: 'https://api.test.com/v1',
    maxRetries: 0, fetch: fetchFn,
});

describe('a contract-assistant turn answered 202 is waited for', () => {
    it('reads the session\'s turns every interval while the stream is down, and answers the settled turn', async () => {
        const fetchFn = answering(turns('pending'), turns('pending'), turns('answered', { changeset_id: 'cs-9' }));
        const settled = await zarelOver(fetchFn).contract.assistant.settled(ACCEPTED, { intervalMs: 5 });
        expect(settled).toMatchObject({ state: 'answered', content: 'Staged.', changeset_id: 'cs-9' });
        const reads = fetchFn.mock.calls.map(([input]) => urlOf(input)).filter((url) => url.endsWith(TURNS));
        expect(reads.length).toBe(3);
    });

    it('answers a turn that failed after the 202 with its refusal\'s code', async () => {
        const fetchFn = answering(turns('failed', { failure_code: 'MODEL_UNAVAILABLE' }));
        const settled = await zarelOver(fetchFn).contract.assistant.settled(ACCEPTED, { intervalMs: 5 });
        expect(settled).toMatchObject({ state: 'failed', failure_code: 'MODEL_UNAVAILABLE' });
    });

    it('ask sends, then waits with that same function', async () => {
        const fetchFn = answering(turns('answered'));
        const asked = await zarelOver(fetchFn).contract.assistant.ask({ session_key: 'cs_1', message: 'add a field' }, { intervalMs: 5 });
        expect(asked.accepted).toEqual(ACCEPTED);
        expect(asked.turn.content).toBe('Staged.');
    });
});
