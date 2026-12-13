// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.drafts.*
//
// A write to a granular contract route does not change the live contract: it edits the
// caller's draft, over the version the draft was taken from, and is answered as the route
// would answer it. Only publishing the draft makes it live, under the version its preview
// named. These are the draft's own operations.
//
// To read the contract as the draft would leave it, send a granular read with the header
// `Zarel-Draft: mine` (`DRAFT_READ_HEADER`), e.g. through a request interceptor. Without it,
// a read answers the live contract.

import type { FetchClient } from '../_internal/fetch-client';
import type {
    ContractDraftPayload,
    DraftOpPayload,
    DraftPublishProposedResponsePayload,
    DraftPublishRequestPayload,
    DraftPublishResponsePayload,
    PublicationDiffPayload,
} from '../generated';

/** The header, and its value, that asks a granular read to answer through the caller's draft. */
export const DRAFT_READ_HEADER = { name: 'Zarel-Draft', value: 'mine' } as const;

/** One edit of a draft, as the request that made it. */
export type DraftOp = DraftOpPayload;

/** The caller's open draft: its edits, its base and the version publishing it would record. */
export type ContractDraft = ContractDraftPayload;

/** `expected_base`: the draft's `base` as the caller's preview answered it. */
export type DraftPublishRequest = DraftPublishRequestPayload;

/** The version the publication produced. */
export type DraftPublishResponse = DraftPublishResponsePayload;

/** The draft's edits wait for approval as `publication` (`202`); the draft is closed `proposed`. */
export type DraftPublishProposedResponse = DraftPublishProposedResponsePayload;

export class DraftsResource {
    constructor(private readonly client: FetchClient) {}

    /** The caller's open draft. A 404 `draft_not_found` when there is none. */
    async mine(): Promise<ContractDraft> {
        return await this.client.get<ContractDraft>('/contract/drafts/mine', undefined, { operationId: 'draftShow' });
    }

    /** Re-take the draft over the live version, and name the version publishing it would record. */
    async preview(): Promise<ContractDraft> {
        return await this.client.post<ContractDraft>('/contract/drafts/mine/preview', undefined, { operationId: 'draftPreview' });
    }

    /** What publishing the draft would change, cut to what the caller may read. */
    async diff(): Promise<PublicationDiffPayload> {
        return await this.client.get<PublicationDiffPayload>('/contract/drafts/mine/diff', undefined, { operationId: 'draftDiff' });
    }

    /**
     * Publish the draft. Pass the base you previewed: a draft over a moved base is refused (409).
     * A draft that changes a section the version in force names approvers for is not live: it
     * answers `publication`, which waits for them.
     */
    async publish(request: DraftPublishRequest = {}): Promise<DraftPublishResponse | DraftPublishProposedResponse> {
        return await this.client.post<DraftPublishResponse | DraftPublishProposedResponse>('/contract/drafts/mine/publish', request, { operationId: 'draftPublish' });
    }

    /** Discard the draft. Nothing is published. */
    async discard(): Promise<void> {
        await this.client.del<void>('/contract/drafts/mine', { operationId: 'draftDiscard' });
    }
}
