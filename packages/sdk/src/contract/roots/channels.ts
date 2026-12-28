// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.channels — the tenant channel-declaration collection plus its
// nested ingress keys (the section `channels/keys`). Distinct from the runtime-PLANE
// `client.runtime` channel-ops resource and from `client.runtime.channelCredentials`,
// a channel's provider credential — this is contract-plane config on the
// admin host. CRUD on /contract/channels (+ /{channel_name}); the
// `keys` sub-node is list/issue on the base and revoke on /{jti}.

import type { FetchClient } from '../../_internal/fetch-client';

type JsonObject = Record<string, unknown>;

export interface ChannelRecord {
    readonly name: string;
    readonly [key: string]: unknown;
}

/** A channel's ingress keys: the credential its adapter presents, issued and revoked (list + issue + revoke). */
export class ChannelKeysResource {
    constructor(private readonly client: FetchClient) {}

    async list(): Promise<JsonObject[]> {
        return await this.client.get('/contract/channels/keys', undefined, { operationId: 'listChannelKeys' });
    }

    /** The body is `channel_name` alone; the route refuses any other key with a 400. */
    async issue(input: { readonly channel_name: string }): Promise<JsonObject> {
        return await this.client.post('/contract/channels/keys', input, { operationId: 'issueChannelKey' });
    }

    async revoke(jti: string): Promise<void> {
        return await this.client.del<void>(`/contract/channels/keys/${encodeURIComponent(jti)}`, { operationId: 'revokeChannelKey' });
    }
}

export class ContractChannelsResource {
    readonly keys: ChannelKeysResource;

    constructor(private readonly client: FetchClient) {
        this.keys = new ChannelKeysResource(client);
    }

    async list(): Promise<ChannelRecord[]> {
        return await this.client.get('/contract/channels', undefined, { operationId: 'listChannels' });
    }

    async get(channelName: string): Promise<ChannelRecord> {
        return await this.client.get(`/contract/channels/${encodeURIComponent(channelName)}`, undefined, { operationId: 'getChannel' });
    }

    async create(input: JsonObject): Promise<ChannelRecord> {
        return await this.client.post('/contract/channels', input, { operationId: 'createChannel' });
    }

    async put(channelName: string, input: JsonObject): Promise<ChannelRecord> {
        return await this.client.put(`/contract/channels/${encodeURIComponent(channelName)}`, input, { operationId: 'replaceChannel' });
    }

    async patch(channelName: string, patch: JsonObject): Promise<ChannelRecord> {
        return await this.client.patch(`/contract/channels/${encodeURIComponent(channelName)}`, patch, { operationId: 'patchChannel' });
    }

    async delete(channelName: string): Promise<void> {
        return await this.client.del<void>(`/contract/channels/${encodeURIComponent(channelName)}`, { operationId: 'deleteChannel' });
    }
}
