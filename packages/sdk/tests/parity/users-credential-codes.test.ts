// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * SDK parity for `client.runtime.users.issueCredentialCode(userName)`, on the
 * client the SDK itself builds: `fetch` is stubbed at the network edge.
 */
import { Zarel } from '../../src/client';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

const ISSUED = { code: 'k3Jq-the-code-handed-over', purpose: 'invitation', expires_at: '2026-10-11T12:00:00.000Z' };

describe('runtime.users.issueCredentialCode', () => {
    it('POSTs to the person\'s credential codes, escaping the name, and unwraps the envelope', async () => {
        const fetchFn: MockFetch = jest.fn((_input: string | URL | Request, _init?: RequestInit) => Promise.resolve(new Response(
            JSON.stringify({ success: true, data: ISSUED }), { status: 201, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })));
        const zarel = new Zarel({ runtimeToken: 'admin-token', runtimeBaseUrl: 'https://t.test/v1', maxRetries: 0, fetch: fetchFn });
        const issued = await zarel.runtime.users.issueCredentialCode('ana+ops@acme.test');
        expect(issued).toEqual(ISSUED);
        expect(fetchFn).toHaveBeenCalledTimes(1);
        const url = new URL(fetchFn.mock.calls[0]![0] as string);
        expect(url.pathname).toBe('/v1/runtime/users/ana%2Bops%40acme.test/credential-codes');
        expect(fetchFn.mock.calls[0]![1]!.method).toBe('POST');
    });
});
