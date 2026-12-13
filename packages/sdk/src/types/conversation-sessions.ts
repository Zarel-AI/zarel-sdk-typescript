// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { ConversationPendingConfirmationPayload, ConversationTurnAnswerPayload, ConversationTurnPayload } from '../generated';
// ═══════════════════════════════════════════════════════════════════════════
// Conversation session history types — derived from the runtime API's OpenAPI document
// ═══════════════════════════════════════════════════════════════════════════

export type ConversationSessionStatus = 'active' | 'expired' | 'cleared';

export interface ConversationSessionSummary {
    tenant_name: string;
    session_key: string;
    user_name: string;
    channel_name: string;
    status: ConversationSessionStatus;
    turn_count: number;
    created_at: string;
    last_activity: string;
}

/**
 * A stored turn as the turns reads and a session's transcript answer it, DERIVED from the published
 * `ConversationTurn`. `state` says how it settled: a `failed` assistant turn is a turn refused before it
 * acted, and carries the refusal's code as `failure_code`; an `answered` one carries its `answer`.
 */
export type ConversationTurnRecord = ConversationTurnPayload;

/** An answered turn's answer, whole, as it was stored when the turn settled: what its synchronous answer said. */
export type ConversationTurnAnswer = ConversationTurnAnswerPayload;

export interface ConversationActionRecord {
    id: string;
    session_key: string;
    turn_number: number;
    action_type: string;
    entity_name: string;
    record_id: string;
    action_data?: Record<string, unknown>;
    changed_fields?: string[];
    actor?: string;
    created_at: string;
}

export interface ConversationSessionDetail {
    session: ConversationSessionSummary & {
        /**
         * Session-level snapshot of the actor's roles. NOT
         * a security gate — exposed for observability / UI display only.
         */
        roles_snapshot: string[];
        metadata: Record<string, unknown>;
        current_phase?: string;
        updated_at: string;
    };
    turns: ConversationTurnRecord[];
    actions: ConversationActionRecord[];
    /**
     * The challenge the session holds pending, the same control the turn that raised it answered:
     * a client reconciling the session offers Confirm / Cancel from here. Absent when none is pending.
     */
    pending_confirmation?: ConversationPendingConfirmationPayload;
}

export interface ConversationSessionListParams {
    channel_name?: string;
    status?: ConversationSessionStatus;
    from?: string;
    to?: string;
    limit?: number;
    offset?: number;
}

export type ConversationSessionListResponse = ConversationSessionSummary[];

export type ConversationSessionDetailResponse = ConversationSessionDetail;

export type ConversationSessionActionsResponse = ConversationActionRecord[];
