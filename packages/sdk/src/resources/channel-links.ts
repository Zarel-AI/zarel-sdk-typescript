// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * A person's links of their channel accounts to themselves (channels §7): the signed-in person asks for a one-time
 * code, sends it from the channel account to link, and that account then acts as them on the channel, with their own
 * roles capped by what the channel admits. Every call needs a person's own token: a channel party's or an API key's is
 * refused `403 PERSON_REQUIRED`.
 */

import type { FetchClient } from '../_internal/fetch-client';

/** One of the person's links: a channel account bound to them. */
export interface ChannelLink {
    /** The binding's id, which an unlink names. */
    id: number;
    channel: string;
    verified: boolean;
    verified_at: string | null;
    /** How the binding was verified: `link_code` for one the person linked themselves. */
    verification_method: string | null;
}

/** The person's links, and the channels on which they may link an account. */
export interface ChannelLinks {
    links: ChannelLink[];
    channels: string[];
}

/** A code to send from the channel account, once, before it expires. */
export interface ChannelLinkCode {
    channel: string;
    /** Answered once: the runtime keeps only its digest. */
    code: string;
    expires_at: string;
}

export class ChannelLinksResource {
    constructor(private readonly client: FetchClient) {}

    /** The caller's own links, and the channels they may link. */
    async list(): Promise<ChannelLinks> {
        return await this.client.get<ChannelLinks>('/runtime/channel-links', undefined, { operationId: 'listChannelLinks' });
    }

    /**
     * A one-time code to link an account on `channel`, valid ten minutes, which supersedes the caller's earlier code for
     * the channel. Sent again under its `Idempotency-Key` after the first answered, it is refused `409
     * idempotent_write_answer_not_repeatable` (a `ZarelAPIError`): ask again for a new code.
     */
    async create(channel: string): Promise<ChannelLinkCode> {
        return await this.client.post<ChannelLinkCode>('/runtime/channel-links', { channel }, { operationId: 'createChannelLinkCode' });
    }

    /** Unlink one of the caller's own: the account no longer acts as them, and may be linked again. */
    async delete(id: number): Promise<void> {
        await this.client.del(`/runtime/channel-links/${encodeURIComponent(String(id))}`, { operationId: 'deleteChannelLink' });
    }
}
