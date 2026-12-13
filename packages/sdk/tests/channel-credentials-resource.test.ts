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

    it('put → PUT with the fields it was given, whatever the transport declares', async () => {
        const client = createMockClient();
        await resourceOver(client).put('support-bot', { bot_token: '1:t' });
        expect(client.put).toHaveBeenCalledWith('/runtime/channels/credentials/support-bot', { bot_token: '1:t' }, { operationId: 'setChannelCredential' });
        const meta = { access_token: 'EAAG', app_secret: 's', phone_number_id: '1055', verify_token: 'v' };
        await resourceOver(client).put('wa', meta);
        expect(client.put).toHaveBeenLastCalledWith('/runtime/channels/credentials/wa', meta, { operationId: 'setChannelCredential' });
    });

    it('delete → DELETE /runtime/channels/credentials/{channel_name}', async () => {
        const client = createMockClient();
        await resourceOver(client).delete('support-bot');
        expect(client.del).toHaveBeenCalledWith('/runtime/channels/credentials/support-bot', { operationId: 'deleteChannelCredential' });
    });
});
