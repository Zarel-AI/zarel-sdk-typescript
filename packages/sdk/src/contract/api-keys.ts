// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.identity.keys — the tenant's API keys (ADR-0151 D3; the section `identity/keys`), on the admin host. `create` answers the
// key itself ONCE (`api_key`); nothing reads it back. A key's roles are not granted here: they are
// assigned to its identity (`<name>@api-key`) through `client.runtime.roles`, as a person's are.

import type { FetchClient } from '../_internal/fetch-client';
import type { ApiKeyCreatePayload, ApiKeyListPayload, ApiKeyOnePayload, CreatedApiKeyPayload } from '../generated';

export class ApiKeysResource {
    constructor(private readonly client: FetchClient) {}

    /** Every key the tenant ever issued, revoked ones included, with the roles each identity holds now. */
    async list(): Promise<ApiKeyListPayload> {
        return await this.client.get('/contract/identity/keys', undefined, { operationId: 'listApiKeys' });
    }

    /** Create a key. The answer's `api_key` is the only time the key is answered. */
    async create(input: ApiKeyCreatePayload): Promise<CreatedApiKeyPayload> {
        return await this.client.post('/contract/identity/keys', input, { operationId: 'createApiKey' });
    }

    /** Revoke a key: idempotent, and its identity holds no role from the next request on. */
    async revoke(name: string): Promise<ApiKeyOnePayload> {
        return await this.client.del(`/contract/identity/keys/${encodeURIComponent(name)}`, { operationId: 'revokeApiKey' });
    }
}

/** `contract.identity`: what the tenant issues to reach it. `keys` is the section `identity/keys`. */
export class ContractIdentityResource {
    readonly keys: ApiKeysResource;

    constructor(client: FetchClient) {
        this.keys = new ApiKeysResource(client);
    }
}
