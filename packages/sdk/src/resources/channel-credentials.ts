// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Channel provider credential resource: the credential of the tenant's own account with the provider (a bot
 * token; a Meta app's access token, app secret, number id and verification token), per declared
 * `channels[]` name. Write-only on the secrets — the credential door (`runtime.credentials.put(kind, name, body)`, kind `channel`) takes the fields the channel's
 * transport declares, forwards them to edge-custody and the runtime keeps no copy; `get` / `list` return only masked metadata (`••••` and the last
 * four characters). An unauthorized caller reads `404`, indistinguishable from "not configured".
 */

import type { FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';

export type ChannelCredentialMetadata = components['schemas']['ChannelCredential'];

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

}
