// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Channel provider credential resource: the credential of the tenant's own account with the provider (a bot
 * token; a Meta app's access token, app secret, number id and verification token), per declared
 * `channels[]` name. Write-only on the secrets — `put` takes the fields the channel's transport declares, forwards them to edge-custody
 * and the runtime keeps no copy; `get` / `list` return only masked metadata (`••••` and the last
 * four characters). An unauthorized caller reads `404`, indistinguishable from "not configured".
 */

import type { FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';

export type ChannelCredentialMetadata = components['schemas']['ChannelCredential'];

export type ChannelCredentialPutInput = components['schemas']['ChannelCredentialWriteBody'];

export class ChannelCredentialsResource {
    constructor(private readonly client: FetchClient) {}

    /** List masked metadata for every channel that has a stored provider credential. */
    async list(): Promise<ChannelCredentialMetadata[]> {
        return await this.client.get<ChannelCredentialMetadata[]>('/runtime/channels/credentials', undefined, { operationId: 'listChannelCredentials' });
    }

    /** Masked metadata for one declared channel's credential. 404 if not authorized / not configured. */
    async get(channelName: string): Promise<ChannelCredentialMetadata> {
        return await this.client.get<ChannelCredentialMetadata>(
            `/runtime/channels/credentials/${encodeURIComponent(channelName)}`,
            undefined,
            { operationId: 'getChannelCredential' },
        );
    }

    /**
     * Set / replace a channel's credential: exactly the fields its transport declares. Idempotent UPSERT; a webhook
     * secret the transport has custody generate is not part of it.
     * `null` when a retry of this request under its `Idempotency-Key` finds the credential already removed.
     */
    async put(channelName: string, input: ChannelCredentialPutInput): Promise<ChannelCredentialMetadata | null> {
        return await this.client.put<ChannelCredentialMetadata | null>(
            `/runtime/channels/credentials/${encodeURIComponent(channelName)}`,
            input,
            { operationId: 'setChannelCredential' },
        );
    }

    /** Remove a channel's credential (its secrets are wiped). */
    async delete(channelName: string): Promise<void> {
        await this.client.del(`/runtime/channels/credentials/${encodeURIComponent(channelName)}`, { operationId: 'deleteChannelCredential' });
    }
}
