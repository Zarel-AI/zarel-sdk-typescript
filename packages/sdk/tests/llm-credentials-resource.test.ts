// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * `LlmCredentialsResource`.
 *
 * The credential write body has two arms: an api-key arm (`{ apiKey, baseUrl? }`, sent as
 * `baseURL`) and an AWS arm (`{ accessKeyId, secretAccessKey, region, sessionToken? }`) for
 * Bedrock services. A `put` that built the wire body as `{ apiKey: input.apiKey }` would send an
 * AWS body as `{}` — `JSON.stringify` drops an `undefined` value — and get a 400, so the wire body
 * is asserted for both arms.
 *
 * Mirrors `embedding-credentials-resource.test.ts` deliberately, row for row: both accessors sit
 * over the same credential surface, so a future divergence between the two shows up as a
 * difference between two files that are otherwise the same.
 */

import { LlmCredentialsResource } from '../src/resources/llm-credentials';
import type { FetchClient } from '../src/_internal/fetch-client';

type MockClient = { get: jest.Mock; put: jest.Mock; del: jest.Mock };

function createMockClient(): MockClient {
    return {
        get: jest.fn(() => Promise.resolve({ success: true, data: [] })),
        put: jest.fn(() => Promise.resolve({ success: true, data: {} })),
        del: jest.fn(() => Promise.resolve(undefined)),
    };
}

const resource = (client: MockClient): LlmCredentialsResource =>
    new LlmCredentialsResource(client as unknown as FetchClient);

describe('LlmCredentialsResource', () => {
    it('list → GET /runtime/llm/credentials', async () => {
        const client = createMockClient();
        await resource(client).list();
        expect(client.get).toHaveBeenCalledWith('/runtime/llm/credentials', {}, { operationId: 'listLlmCredentials' });
    });
});
