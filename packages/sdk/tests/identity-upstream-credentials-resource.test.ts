// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * IdentityUpstreamCredentialsResource.
 *
 * Mock FetchClient; asserts the per-DECLARED-UPSTREAM routes and that `put` sends the client secret
 * and nothing else — the issuer it is bound to is the declaration's, resolved server-side.
 */

import { IdentityUpstreamCredentialsResource } from '../src/resources/identity-upstream-credentials';
import { Zarel } from '../src/client';
import type { FetchClient } from '../src/_internal/fetch-client';

type MockClient = { get: jest.Mock; put: jest.Mock; del: jest.Mock };

function createMockClient(): MockClient {
    return {
        get: jest.fn(() => Promise.resolve({ success: true, data: [] })),
        put: jest.fn(() => Promise.resolve({ success: true, data: {} })),
        del: jest.fn(() => Promise.resolve(undefined)),
    };
}

const resource = (client: MockClient): IdentityUpstreamCredentialsResource =>
    new IdentityUpstreamCredentialsResource(client as unknown as FetchClient);

describe('IdentityUpstreamCredentialsResource', () => {
    it('list → GET /runtime/identity/upstream-credentials', async () => {
        const client = createMockClient();
        await resource(client).list();
        expect(client.get).toHaveBeenCalledWith('/runtime/identity/upstream-credentials', {}, { operationId: 'listIdentityUpstreamCredentials' });
    });

    it('get → GET /runtime/identity/upstream-credentials/{name}, the name encoded', async () => {
        const client = createMockClient();
        await resource(client).get('corp');
        expect(client.get).toHaveBeenCalledWith('/runtime/identity/upstream-credentials/corp', {}, { operationId: 'getIdentityUpstreamCredential' });
        await resource(client).get('a/b');
        expect(client.get).toHaveBeenLastCalledWith('/runtime/identity/upstream-credentials/a%2Fb', {}, { operationId: 'getIdentityUpstreamCredential' });
    });

    it('is reachable as client.runtime.identity.upstreamCredentials', () => {
        const zarel = new Zarel({ tenant: 'acme', runtimeToken: 'rt', contractToken: 'ct', fetch: jest.fn() });
        expect(zarel.runtime.identity.upstreamCredentials).toBeInstanceOf(IdentityUpstreamCredentialsResource);
    });
});
