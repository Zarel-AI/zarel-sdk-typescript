// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { SystemResource } from '../src/resources/system';
import type { FetchClient } from '../src/_internal/fetch-client';

type MockClient = {
    get: jest.Mock;
};

function createMockClient(): MockClient {
    return {
        get: jest.fn(() => {
            return Promise.resolve({ status: 'healthy', timestamp: new Date().toISOString() });
        }),
    };
}

describe('SystemResource', () => {
    it('calls GET /health', async () => {
        const client = createMockClient();
        const resource = new SystemResource(client as unknown as FetchClient);

        await resource.health();

        expect(client.get).toHaveBeenCalledWith('/health', undefined, { operationId: 'getHealth' });
    });

    it('serves no API-key management: keys are managed on the website, and a client only exchanges one', () => {
        const resource = new SystemResource(createMockClient() as unknown as FetchClient);
        for (const method of ['createApiKey', 'listApiKeys', 'deleteApiKey']) {
            expect(method in resource).toBe(false);
        }
    });
});
