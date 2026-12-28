// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { operations } from '../generated/runtime';
import type {
    AssistantConversationTurnPayload,
    AssistantSessionSummaryPayload,
    AssistantTurnAcceptedPayload,
    ConfirmationDecisionBodyPayload,
    ConversationConnectionRequiredPayload,
    ConversationDebugPayload,
    ConversationTurnReplayPayload,
    ConversationPendingApprovalPayload,
    ConversationPendingConfirmationPayload,
    ConversationTurnAcceptedPayload,
    ConversationTurnResponsePayload,
    ConversationSendBodyPayload,
} from '../generated';
// ═══════════════════════════════════════════════════════════════════════════
// Conversation / conversation types — derived from the runtime API's OpenAPI document
// ═══════════════════════════════════════════════════════════════════════════

// ── Conversation ────────────────────────────────────────────────────────────────

// Derived from the generated OpenAPI types — the canonical transport enum;
// never a literal copy.
export type Channel = NonNullable<NonNullable<operations['listConversationSessions']['parameters']['query']>['channel_name']>;

/**
 * THE TURN BODY, DERIVED from the runtime API's OpenAPI document, so there is one description
 * of it.
 *
 * `session_key` is REQUIRED: the route does not create a session lazily, and answers 400
 * without one. There is no `role` key.
 */
export type ConversationRequest = ConversationSendBodyPayload;

/**
 * The confirmation a turn left pending, DERIVED from the published document. Answer it with
 * `conversation.confirm(id, …)`; it never carries the token, which stays on the server.
 */
export type ConversationPendingConfirmation = ConversationPendingConfirmationPayload;

/**
 * A person-run server a turn's call was refused for because the caller has not connected to it
 * (ADR-0152 D4), DERIVED from the published document. Offer it with
 * `runtime.mcpServers.connections.start(namespace)`, which answers the URL the person consents at.
 */
export type ConversationConnectionRequired = ConversationConnectionRequiredPayload;

/** An approval request a turn raised or listed, and the page a person decides it on, DERIVED from the published document. */
export type ConversationPendingApproval = ConversationPendingApprovalPayload;

/** A decision on a pending confirmation: the session it is pending in, and `confirm` | `decline`. */
export type ConfirmationDecisionRequest = ConfirmationDecisionBodyPayload;

/** The per-turn treatment overrides, as the published body declares them. */
export type InteractionContext = NonNullable<ConversationRequest['interaction']>;

// There is deliberately no `IntentType` union: no finite list can be correct, because two of the
// canonical intent families are parametric over the entity and action names each tenant chooses.
// `intent_type` is a `string`, as the runtime API's OpenAPI document declares it.

/** What a turn did, on a deployment with debug output on, DERIVED from the published document. */
export type ConversationDebugInfo = ConversationDebugPayload;

/**
 * One turn's reply, from `send` or a confirmation decision, DERIVED from the published document.
 *
 * `pending_confirmation` is present while the session waits on a confirmation. A contract-required
 * confirmation is satisfied only by `conversation.confirm(pending_confirmation.id, …)` (or, on a
 * text channel, by replying its `code`): a message that merely says "yes" confirms nothing.
 */
export type ConversationResponse = ConversationTurnResponsePayload;

/**
 * What `send` and a confirmation decision answer once the turn kept the person's turn (`202`),
 * DERIVED from the published document. The turn is worked after the answer: its outcome is
 * the answer kept `pending` under `turn_number`, which `conversation.settled(…)` waits for.
 */
export type ConversationTurnAccepted = ConversationTurnAcceptedPayload;

/** Whether a turn's answer is a `202`: the turn is still being worked, and its reply is read later. */
export function isTurnAccepted<T extends object>(answer: T | ConversationTurnAccepted): answer is ConversationTurnAccepted {
    return Object.prototype.hasOwnProperty.call(answer, 'turn_number')
        && (answer as { state?: unknown }).state === 'pending';
}

/**
 * The answer to a turn sent again under its `Idempotency-Key`, DERIVED from the published document: no turn ran,
 * and `data` is the turn the first attempt kept, as the turn's read answers it now (it may have settled since
 * the `202`). The SDK keys every send, so a retry of one whose answer was lost gets it.
 */
export type ConversationTurnReplay = ConversationTurnReplayPayload;

/** Whether a turn's answer is the replay of one already kept (`deduplicated: true`, `data` the turn). */
export function isTurnReplay<T extends object>(answer: T | ConversationTurnReplay): answer is ConversationTurnReplay {
    return (answer as { deduplicated?: unknown }).deduplicated === true && Object.prototype.hasOwnProperty.call(answer, 'data');
}

/** A contract-assistant turn the send kept and is working, DERIVED from the published document. */
export type AssistantTurnAccepted = AssistantTurnAcceptedPayload;

/** A stored turn of a contract-assistant session, as its turns read answers it (the newest also names the pending `changeset_id`). */
export type AssistantConversationTurn = AssistantConversationTurnPayload;

/**
 * One of the caller's assistant sessions, as the list reads it: `title` is the start of the person's first message on
 * one line (`null` when it has none), `resumable` whether the conversation can still be taken up, and `changeset_id`
 * the session's pending changeset when it has one.
 */
export type AssistantSessionSummary = AssistantSessionSummaryPayload;

export interface ConversationTurn {
    role: 'user' | 'assistant' | 'system';
    content: string;
    timestamp: string;
    intent_id?: string;
    metadata?: {
        intent_type?: string;
        entity_name?: string;
        data?: Record<string, unknown>;
        interaction_context?: {
            channel_name?: string;
            audience?: string;
            modality?: string;
            renderer_name?: string;
        };
    };
}

export interface ConversationHistoryResponse {
    success: true;
    history: ConversationTurn[];
}

