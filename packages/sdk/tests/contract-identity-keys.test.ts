// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// `client.contract.identity.keys` — the tenant's API keys, the section `identity/keys`: each call
// goes to `/contract/identity/keys` under the operation id the published document gives it.
import { describe, it, expect, jest } from '@jest/globals';
import type { FetchClient } from '../src/_internal/fetch-client';
import { ContractNamespace } from '../src/contract';
import { CONTRACT_OPERATIONS } from '../src/generated/unwrap-map';

function clientOf(): { client: FetchClient; get: jest.Mock; post: jest.Mock; del: jest.Mock } {
    const get = jest.fn(async (..._args: unknown[]) => ({ keys: [] }));
    const post = jest.fn(async (..._args: unknown[]) => ({ key: { name: 'ci' }, api_key: 'zrl_sk_x' }));
    const del = jest.fn(async (..._args: unknown[]) => ({ key: { name: 'ci' } }));
    return { client: { get, post, del } as unknown as FetchClient, get, post, del };
}

describe('contract.identity.keys', () => {
    it('lists, creates and revokes over `/contract/identity/keys`', async () => {
        const { client, get, post, del } = clientOf();
        const keys = new ContractNamespace(client).identity.keys;
        await keys.list();
        await keys.create({ name: 'ci', plane: 'runtime' });
        await keys.revoke('ci/1');
        expect(get).toHaveBeenCalledWith('/contract/identity/keys', undefined, { operationId: 'listApiKeys' });
        expect(post).toHaveBeenCalledWith('/contract/identity/keys', { name: 'ci', plane: 'runtime' }, { operationId: 'createApiKey' });
        expect(del).toHaveBeenCalledWith('/contract/identity/keys/ci%2F1', { operationId: 'revokeApiKey' });
    });

    it('names operations the published document holds', () => {
        const published: Record<string, unknown> = CONTRACT_OPERATIONS;
        for (const operationId of ['listApiKeys', 'createApiKey', 'revokeApiKey']) expect(Object.keys(published)).toContain(operationId);
    });

    it('is not `contract.apiKeys`', () => {
        expect(Object.keys(new ContractNamespace(clientOf().client))).not.toContain('apiKeys');
    });
});
