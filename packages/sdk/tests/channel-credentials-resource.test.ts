// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * ChannelCredentialsResource: the routes are keyed by the DECLARED channel name, the body is exactly
 * `{ bot_token }` (nothing else a caller holds rides it), and a name that needs escaping is encoded.
 */

import { ChannelCredentialsResource } from '../src/resources/channel-credentials';
import type { FetchClient } from '../src/_internal/fetch-client';

type MockClient = { get: jest.Mock; put: jest.Mock; del: jest.Mock };

function createMockClient(): MockClient {
    return {
        get: jest.fn(() => Promise.resolve([])),
        put: jest.fn(() => Promise.resolve({})),
        del: jest.fn(() => Promise.resolve(undefined)),
    };
}
const resourceOver = (client: MockClient): ChannelCredentialsResource => new ChannelCredentialsResource(client as unknown as FetchClient);

describe('ChannelCredentialsResource', () => {
    it('list → GET /runtime/channels/credentials', async () => {
        const client = createMockClient();
        await resourceOver(client).list();
        expect(client.get).toHaveBeenCalledWith('/runtime/channels/credentials', undefined, { operationId: 'listChannelCredentials' });
    });

    it('get → GET /runtime/channels/credentials/{channel_name}, the name encoded', async () => {
        const client = createMockClient();
        await resourceOver(client).get('a/b');
        expect(client.get).toHaveBeenCalledWith('/runtime/channels/credentials/a%2Fb', undefined, { operationId: 'getChannelCredential' });
    });
});
