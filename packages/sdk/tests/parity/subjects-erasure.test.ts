// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * SDK parity for `client.runtime.subjects.erase(entity, id)`, on the
 * `POST /runtime/subjects/{entity}/{id}/erasure` the document publishes.
 */
import { Zarel } from '../../src/client';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

const ERASED = { entity: 'patients', id: 42, erased: true };

describe('runtime.subjects.erase', () => {
    it('POSTs to the subject\'s erasure and unwraps the envelope', async () => {
        const fetchFn: MockFetch = jest.fn((_input: string | URL | Request, _init?: RequestInit) => Promise.resolve(new Response(
            JSON.stringify({ success: true, data: ERASED }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })));
        const zarel = new Zarel({ runtimeToken: 'owner-token', runtimeBaseUrl: 'https://t.test/v1', maxRetries: 0, fetch: fetchFn });
        expect(await zarel.runtime.subjects.erase('patients', 42)).toEqual(ERASED);
        expect(fetchFn).toHaveBeenCalledTimes(1);
        expect(new URL(fetchFn.mock.calls[0]![0] as string).pathname).toBe('/v1/runtime/subjects/patients/42/erasure');
        expect(fetchFn.mock.calls[0]![1]!.method).toBe('POST');
    });
});
