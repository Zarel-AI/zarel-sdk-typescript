// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.assistant.* — ergonomic accessors over the contract authoring assistant.
//
// Maps the 8 `/contract/assistant/*` paths (contract plane) to typed methods.
// The transport unwraps the `{success,data}` envelope via the codegen unwrap
// map (operationIds assistantCreateSession/ConversationSend/GetChangeset/ApplyChangeset/
// PutCheckLabels/DiscardChangeset), and returns the dry run's bare `{report_id,status}` whole
// (assistantDryRunChangeset). The conversation turn NEVER mutates; apply is the sole
// mutation entry point and carries the changeset's `base`.

import type { FetchClient } from '../_internal/fetch-client';
import type { AssistantCheckLabelsPayload, AssistantStagedCheckLabelsPayload, PublicationDiffPayload, PublicationProposedPayload } from '../generated';
import { awaitSettled, type SettleTiming } from '../_internal/settle';
import type { AssistantConversationTurn, AssistantSessionSummary, AssistantTurnAccepted } from '../types/conversation';
import type { EventStreamHandle, EventStreamHandlers, EventStreamOptions } from '../types/events-stream';
import type { SpecDryRunReplayWindow, SpecDryRunSubmitResponse } from '../types/contracts';

export interface CreateSessionInput {
    readonly llm_service?: string;
    readonly locale?: string;
}

export interface ConversationSendInput {
    readonly session_key: string;
    readonly message: string;
    readonly llm_service?: string;
    readonly locale?: string;
}

export interface ApplyChangesetInput {
    /** The changeset's `base`, as its preview answered it: deliberate consent over a known base. */
    readonly base: string;
    readonly force?: boolean;
}

/** The window replayed; a changeset's dry run replays every past conversation in it. */
export interface DryRunChangesetInput {
    readonly replay_window: SpecDryRunReplayWindow;
}

export interface CreateSessionResult {
    readonly session_key: string;
}

/** `send` answers once the person's turn is kept (`202`); its outcome is read with {@link AssistantResource.settled}. */
export type ConversationSendResult = AssistantTurnAccepted;

/** How {@link AssistantResource.settled} waits for a turn answered `202`. */
export type AssistantSettleOptions = SettleTiming;

/** A contract-assistant turn that settled: the `202` it was sent as, and the stored turn it settled as. */
export interface AssistantSettled {
    readonly accepted: AssistantTurnAccepted;
    readonly turn: AssistantConversationTurn;
}

export type ChangesetStatus = 'pending' | 'applied' | 'discarded' | 'stale';

export interface ChangesetPreview {
    readonly id: string;
    readonly status: ChangesetStatus;
    /** The base the changeset was seeded over: the version, its labels and every row a document declares. */
    readonly base: string;
    readonly draft_yaml: string;
    /**
     * What an apply of the changeset would change now, as `PublicationDiff`, cut to the sections the
     * caller may read; null when the changeset is not pending or could not be previewed.
     */
    readonly diff: PublicationDiffPayload | null;
    /**
     * Why a pending changeset has no `diff`: the refusal an apply would answer, or `preview_failed`
     * when the preview itself faulted; null otherwise. A null `diff` is never an empty one.
     */
    readonly preview_error: ChangesetPreviewError | null;
    /**
     * The label of each check the `diff` adds or changes: what the platform wrote when the
     * assistant staged it, or the person's own words — `null` in a locale with none yet, which an
     * apply refuses (`unlabelled_check`). Empty when `diff` is null.
     */
    readonly check_labels: readonly StagedCheckLabels[];
}

/** One staged check's label, in every locale; `null` where a locale has none. */
export type StagedCheckLabels = AssistantStagedCheckLabelsPayload;

export interface ChangesetPreviewError {
    readonly code: string;
    readonly message: string;
}

export interface ApplyResult {
    readonly applied: true;
    readonly applied_version: number;
    /** The version this apply produced; the next changeset is seeded on it. */
    readonly spec_hash?: string;
    readonly diff: PublicationDiffPayload;
    readonly stripped_grants: string[];
}

/**
 * The changeset waits for approval (`202`): it changes a section the version in force names
 * approvers for, nothing of it is live until they approve `publication`, and it stays pending.
 */
export interface ApplyProposedResult {
    readonly applied: false;
    readonly diff: PublicationDiffPayload;
    readonly stripped_grants: unknown[];
    readonly publication: PublicationProposedPayload;
}

/**
 * An apply sent again under its `Idempotency-Key`: what the first one made, answered without the `diff` and the
 * `stripped_grants`, which the ledger does not hold. `applied` says whether a publication went live; `publication` is the
 * proposal an apply that waits for approval made (an apply that changed nothing is answered its `422` again). The SDK keys every apply, so a retry after a lost answer gets this (the transport unwraps the envelope, so its
 * `deduplicated` flag is not on it).
 */
export type ApplyReplayResult =
    | { readonly applied: true; readonly applied_version: number; readonly spec_hash: string }
    | { readonly applied: false; readonly publication: PublicationProposedPayload };

export interface DiscardResult {
    readonly discarded: boolean;
}

/** A page of the list: how many, and from which. The server caps `limit`. */
export type ListAssistantSessionsParams = {
    readonly limit?: number;
    readonly offset?: number;
};

const BASE = '/contract/assistant';

/** `client.contract.assistant.conversation` — the assistant's conversation, mirroring `/contract/assistant/conversation`. */
export class AssistantConversationResource {
    readonly sessions: AssistantSessionsResource;

    constructor(client: FetchClient) {
        this.sessions = new AssistantSessionsResource(client);
    }
}

/** `client.contract.assistant.conversation.sessions` — the assistant's sessions. */
export class AssistantSessionsResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * GET /contract/assistant/conversation/sessions — the caller's own sessions, newest activity first. The server
     * decides whose they are from the token; a session another person owns is never listed.
     */
    async list(params?: ListAssistantSessionsParams): Promise<AssistantSessionSummary[]> {
        return await this.client.get(`${BASE}/conversation/sessions`, params, { operationId: 'assistantListSessions' });
    }
}

/** How a turn is sent: the key it is carried out once under (64 lowercase hex characters), minted per call when absent. */
export interface AssistantSendOptions {
    idempotencyKey?: string;
}

export class AssistantResource {
    readonly conversation: AssistantConversationResource;

    constructor(private readonly client: FetchClient) {
        this.conversation = new AssistantConversationResource(client);
    }

    /** POST /contract/assistant/conversation/sessions — opens a contract-scope conversation. */
    async createSession(input: CreateSessionInput = {}, options?: AssistantSendOptions): Promise<CreateSessionResult> {
        return await this.client.post(`${BASE}/conversation/sessions`, input, {
            operationId: 'assistantCreateSession',
            ...(options?.idempotencyKey !== undefined ? { headers: { 'Idempotency-Key': options.idempotencyKey } } : {}),
        });
    }

    /**
     * POST /contract/assistant/conversation/send — one turn. Stages but NEVER applies. Answers `202` once the
     * person's turn is kept, and the turn is worked after the answer: wait for it with {@link AssistantResource.settled},
     * or read it with `listTurns`. A turn refused before it kept anything throws its refusal at once.
     * A send is keyed: sent again under its key it keeps no second turn and answers the turn the first kept, as the
     * session's turns read answers it now (an `AssistantConversationTurn`, which may have settled since), and `ask` reads
     * that as the `202` it stands in for.
     */
    async conversationSend(input: ConversationSendInput, options?: AssistantSendOptions): Promise<ConversationSendResult | AssistantConversationTurn> {
        return await this.client.post(`${BASE}/conversation/send`, input, {
            operationId: 'assistantConversationSend',
            // Absent, the transport mints the key, and keeps it for every attempt of this call.
            ...(options?.idempotencyKey !== undefined ? { headers: { 'Idempotency-Key': options.idempotencyKey } } : {}),
        });
    }

    /**
     * GET /contract/assistant/conversation/sessions/:session_key/turns — the session's turns, oldest
     * first, as `ConversationTurn`: the runtime plane's own turns read, so a turn's state, its refusal's
     * code and its answer are read the same on either plane.
     */
    async listTurns(sessionKey: string): Promise<AssistantConversationTurn[]> {
        return await this.client.get(`${BASE}/conversation/sessions/${encodeURIComponent(sessionKey)}/turns`, undefined, { operationId: 'assistantListTurns' });
    }

    /**
     * GET /contract/assistant/events/stream — the announcement a turn of the actor's own sessions settled
     * (`conversation.turn_created`), told to the session's owner only. Liveness, not the answer: read the turn.
     */
    streamEvents(handlers: EventStreamHandlers, options?: EventStreamOptions): EventStreamHandle {
        return this.client.openEventStream(`${BASE}/events/stream`, handlers, options ?? {});
    }

    /**
     * Wait for a turn answered `202` to settle, and answer its stored turn — `answered` (its reply is `content`,
     * its `answer` whole, the session's pending `changeset_id` on the newest) or `failed` with the refusal's code
     * as `failure_code`. The very wait `runtime.conversation.settled` is (`_internal/settle.ts`): it wakes on the
     * stream's announcement and on a reconnect, and reads the session's turns every `intervalMs` while the stream is down.
     */
    async settled(accepted: AssistantTurnAccepted, options?: AssistantSettleOptions): Promise<AssistantConversationTurn> {
        return await awaitSettled<AssistantConversationTurn>({
            sessionKey: accepted.session_key,
            turnNumber: accepted.turn_number,
            read: async () => {
                const turn = (await this.listTurns(accepted.session_key)).find((t) => t.turn_number === accepted.turn_number);
                if (turn === undefined) throw new Error(`the turn ${accepted.turn_number} of session '${accepted.session_key}' is not in its turns`);
                return turn;
            },
            openStream: (handlers, streamOptions) => this.streamEvents(handlers, streamOptions),
        }, options);
    }

    /** Send a message and answer when its turn has settled: `conversationSend`, then {@link AssistantResource.settled}. */
    async ask(input: ConversationSendInput, options?: AssistantSettleOptions & AssistantSendOptions): Promise<AssistantSettled> {
        const sent = await this.conversationSend(input, options?.idempotencyKey !== undefined ? { idempotencyKey: options.idempotencyKey } : undefined);
        // A retry of a send already kept answers its turn (`conversationSend`); it stands in for the `202` it replaces, the
        // person's turn being the one before its answer (a turn is kept as that pair).
        const accepted: ConversationSendResult = 'conversation_turn_seq' in sent
            ? sent
            : { session_key: sent.session_key, conversation_turn_seq: sent.turn_number - 1, turn_number: sent.turn_number, state: 'pending' };
        return { accepted, turn: await this.settled(accepted, options) };
    }

    /** GET /contract/assistant/changesets/:id — live preview of the staged delta. */
    async getChangeset(id: string): Promise<ChangesetPreview> {
        return await this.client.get(`${BASE}/changesets/${encodeURIComponent(id)}`, undefined, { operationId: 'assistantGetChangeset' });
    }

    /**
     * POST /contract/assistant/changesets/:id/apply — the SOLE contract-mutation
     * entry point. `base` is deliberate consent over a known base.
     * On staleness throws a `ZarelAPIError` whose `details` carries
     * `reseeded_changeset_id`/`base`.
     */
    async applyChangeset(id: string, input: ApplyChangesetInput): Promise<ApplyResult | ApplyProposedResult | ApplyReplayResult> {
        return await this.client.post(`${BASE}/changesets/${encodeURIComponent(id)}/apply`, input, { operationId: 'assistantApplyChangeset' });
    }

    /**
     * POST /contract/assistant/changesets/:id/dry-run — replay what an apply of the changeset would
     * make live over `replay_window`. Poll the report with `client.contract.spec.dryRun.get`, and
     * cancel it with `client.contract.spec.dryRun.cancel`: a changeset's dry run is one like any
     * other. On a moved base throws as `applyChangeset` does.
     */
    async dryRunChangeset(id: string, input: DryRunChangesetInput): Promise<SpecDryRunSubmitResponse> {
        return await this.client.post(`${BASE}/changesets/${encodeURIComponent(id)}/dry-run`, input, { operationId: 'assistantDryRunChangeset' });
    }

    /**
     * PUT /contract/assistant/changesets/:id/check-labels/:entity/:check — the person's own words for
     * a staged check's label, in every locale, replacing the platform's.
     */
    async putCheckLabels(id: string, entity: string, check: string, labels: AssistantCheckLabelsPayload): Promise<StagedCheckLabels> {
        const path = `${BASE}/changesets/${encodeURIComponent(id)}/check-labels/${encodeURIComponent(entity)}/${encodeURIComponent(check)}`;
        return await this.client.put(path, labels, { operationId: 'assistantPutCheckLabels' });
    }

    /** POST /contract/assistant/changesets/:id/discard — shelve a pending/stale changeset. */
    async discardChangeset(id: string): Promise<DiscardResult> {
        return await this.client.post(`${BASE}/changesets/${encodeURIComponent(id)}/discard`, {}, { operationId: 'assistantDiscardChangeset' });
    }
}
