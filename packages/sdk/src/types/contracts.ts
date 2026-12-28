// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Spec-document types.
 *
 * Wire shapes of the contract API's spec routes, kept as plain interfaces
 * with no dependencies but the publication types they carry: the diff every
 * route answers and the publication a `202` carries.
 */

import type {
    SpecApplyProposedReplayPayload,
    SpecApplyReplayPayload,
    SpecPublishProposedReplayPayload,
    SpecPublishReplayPayload,
} from '../generated';
import type { PublicationDiff, PublicationProposed } from './publications';

// ============================================================================
// Wire shapes for the route bodies + responses
// ============================================================================

/** The root sections of a contract an import can replace. */
export const SPEC_REPLACEABLE_ROOTS = [
    'metadata', 'entities', 'roles', 'authorization', 'actions', 'schemas', 'capabilities', 'flows',
    'constraints', 'events', 'llm', 'embeddings', 'payments', 'treatment', 'channels', 'mcp_servers',
    'schedules', 'quotas', 'timezone', 'identity',
] as const;

export type SpecReplaceableRoot = (typeof SPEC_REPLACEABLE_ROOTS)[number];

/**
 * What an import request replaces, REQUIRED: a selector (`{ kind: all }`, `{ kind: only, only: [<root>, …] }`, or
 * `{ kind: none }`) over the root sections it replaces whole. A listed section the document leaves out becomes empty, one not
 * listed is kept as stored, and a document that carries one not listed is refused.
 */
export type SpecReplaces =
    | { readonly kind: 'all' }
    | { readonly kind: 'only'; readonly only: ReadonlyArray<SpecReplaceableRoot> }
    | { readonly kind: 'none' };

/**
 * Two-plane contract files. `structural` carries the
 * structural YAML (entities, fields, roles, policies, transitions, guards,
 * flows — names/types/policies only). `semanticByLocale` carries the
 * per-locale `.i18n.<locale>.yaml` content as a record keyed by locale code
 * (e.g. `{ en: '...', es: '...' }`). Every locale must validate atomically
 * and name only what the contract declares, or the publish is refused.
 *
 * A single-plane `{yaml: string}` body is not accepted. Send un-split YAML
 * as `files: { structural: yaml }` with no semantic siblings.
 */
export interface SpecFiles {
    readonly structural: string;
    readonly semanticByLocale?: Readonly<Record<string, string>>;
}

export interface SpecPublishRequest {
    readonly files: SpecFiles;
    readonly replaces: SpecReplaces;
    /**
     * The `base` a preview (`spec.diff`) or the snapshot answered: one token over the version, its
     * labels and every row a document declares. A publication that moved any of them since is
     * refused 409 `contract_hash_mismatch`.
     */
    readonly expected_base?: string;
    /**
     * Explicit consent to proceed when plan-as-ceiling
     * enforcement would strip more than the server threshold (10) of
     * over-budget grants; without it such a publish fails 422
     * `strip_threshold_exceeded`.
     */
    readonly force?: boolean;
}

/**
 * The semantic plane alone, over the version in force: the sidecars of the locales to publish, and nothing
 * structural. It declares no section, so it is charged by what it changes — copy to `labels: update` over those
 * locales with `read` of the section each label belongs to, and a text a decision reads (a refusal sentence, an
 * entity's label, description or alias) to the section of that decision.
 */
export interface SpecSemanticsPublishRequest {
    readonly files: { readonly semanticByLocale: Readonly<Record<string, string>> };
    /** REQUIRED: this is a change over the version in force, so it names the base it was made over (`spec.diff`'s `base`). */
    readonly expected_base: string;
}

/** A grant removed by plan-as-ceiling enforcement. */
export interface StrippedGrant {
    readonly role: string;
    readonly kind: 'section' | 'runtime';
    /** Section name for kind='section'; the runtime resource's path for kind='runtime'. */
    readonly target: string;
    readonly action: string;
    readonly reason: 'envelope_exceeded' | 'owner_role_protected';
}

export interface SpecPublishResponse {
    readonly tenant_name: string;
    readonly applied_replaces: SpecReplaces;
    readonly summary: {
        readonly entities: number;
        readonly roles: number;
        readonly actions: number;
    };
    /** `unchanged`: the document would change nothing, so nothing was written and no publication was recorded. */
    readonly outcome: 'published' | 'unchanged';
    /** Grants stripped by this publish ([] when none). */
    readonly stripped_grants: ReadonlyArray<StrippedGrant>;
    /** The version this publish produced or, `unchanged`, the one in force. Not a base: the next publish names the `base` a read answers. */
    readonly spec_hash?: string;
}

/**
 * A publish that waits for approval (`202`): the document changes a section the version in force
 * names approvers for, and nothing of it is live until they approve `publication`.
 */
export interface SpecPublishProposedResponse {
    readonly tenant_name: string;
    readonly applied_replaces: SpecReplaces;
    readonly stripped_grants: ReadonlyArray<StrippedGrant>;
    readonly publication: PublicationProposed;
}

/**
 * A publish sent again under the `Idempotency-Key` it was carried out under: nothing is
 * published, and it answers what the server reads back as it now stands — the outcome and the
 * version (`200`) or the proposal as it was made (`202`). No summary, `stripped_grants` or locale
 * coverage: no store holds them.
 */
export type SpecPublishReplay = SpecPublishReplayPayload;

/** The replay of a publish that waits for approval (`202`): the proposal as it was made. */
export type SpecPublishProposedReplay = SpecPublishProposedReplayPayload;

/**
 * What publishing a document would change. It is applied as the caller would publish it, so send
 * its semantic sidecars by locale, as `publish` sends them, and what it would replace.
 */
export interface SpecDiffRequest {
    readonly proposed_spec: string;
    readonly semantic_by_locale?: Readonly<Record<string, string>>;
    readonly replaces: SpecReplaces;
    /** As `publish` takes it: a document past the strip threshold is previewed only forced. */
    readonly force?: boolean;
}

export interface SpecApplyRequest {
    readonly files: SpecFiles;
    readonly replaces: SpecReplaces;
    /**
     * The `base` a preview (`spec.diff`) or the snapshot answered: one token over the version, its
     * labels and every row a document declares. A publication that moved any of them since is
     * refused 409 `contract_hash_mismatch`.
     */
    readonly expected_base?: string;
    /**
     * Same semantics as `SpecPublishRequest.force`:
     * required to proceed when plan-as-ceiling enforcement would strip more
     * than the server threshold (10) of over-budget grants (422
     * `strip_threshold_exceeded` otherwise).
     */
    readonly force?: boolean;
}

export interface SpecApplyResponse {
    readonly applied: true;
    /** What the apply changed: the version it was made over against the one it made live. */
    readonly diff: PublicationDiff;
    /** Grants stripped by this apply ([] when none). */
    readonly stripped_grants: ReadonlyArray<StrippedGrant>;
    /** The version this apply produced. */
    readonly spec_hash?: string;
}

/** An apply that would change nothing (`200`): nothing was written, and `spec_hash` is the version in force. */
export interface SpecApplyUnchangedResponse {
    readonly applied: false;
    readonly publication?: undefined;
    readonly diff: PublicationDiff;
    readonly stripped_grants: ReadonlyArray<StrippedGrant>;
    readonly spec_hash: string;
}

/** An apply that waits for approval (`202`): nothing of it is live until `publication` is approved. */
export interface SpecApplyProposedResponse {
    readonly applied: false;
    /** What the apply would change once approved: the version in force against the one it would make live. */
    readonly diff: PublicationDiff;
    readonly stripped_grants: ReadonlyArray<StrippedGrant>;
    readonly publication: PublicationProposed;
}

/**
 * An apply sent again under the `Idempotency-Key` it was carried out under: nothing is
 * applied, and it answers what the server reads back as it now stands — whether it applied, the
 * outcome and the version (`200`), or the proposal as it was made (`202`). No `diff` or
 * `stripped_grants`: no store holds them.
 */
export type SpecApplyReplay = SpecApplyReplayPayload;

/** The replay of an apply that waits for approval (`202`): the proposal as it was made. */
export type SpecApplyProposedReplay = SpecApplyProposedReplayPayload;

export interface SpecSnapshotV1Response {
    readonly tenant_name: string;
    readonly spec_version: string;
    readonly contract_version: number;
    readonly hash: string;
    /** What a publication of an edit of this snapshot sends back as `expected_base` (the version, its labels and every row a document declares). */
    readonly base: string;
    readonly contract: unknown;
}

// ============================================================================
// Dry-run wire types.
// ============================================================================

export type SpecDryRunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
export type SpecDryRunOutcome = 'executed' | 'refused' | 'awaiting_human_decision' | 'failed' | 'unknown';
export type SpecDryRunUnknownCause =
    | 'intent_classification_unreusable'
    | 'external_tool_result_uncached'
    | 'reference_to_removed_feature'
    | 'action_values_not_recorded'
    | 'referenced_row_unreadable'
    | 'actor_roles_not_recorded'
    | 'sealed_value_unreadable'
    | 'computed_value_unreadable'
    | 'window_rows_unreadable'
    | 'expression_unevaluable'
    | 'field_not_declared_then'
    | 'rule_not_replayable';

export interface SpecDryRunReplayWindow {
    readonly from: string; // ISO-8601
    readonly to: string;
}

export interface SpecDryRunFilter {
    readonly flow?: string;
    readonly user?: string;
}

/**
 * A dry-run's proposal, sent as `publish` would send it: the replay runs against what a publication
 * of it would make live, and the report says what that publication would change.
 */
export interface SpecDryRunSubmitRequest {
    readonly proposed_spec: string;
    readonly semantic_by_locale?: Readonly<Record<string, string>>;
    readonly replaces: SpecReplaces;
    /** As `publish` takes it: a document past the strip threshold is previewed only forced. */
    readonly force?: boolean;
    readonly replay_window: SpecDryRunReplayWindow;
    readonly filter?: SpecDryRunFilter;
}

export interface SpecDryRunSubmitResponse {
    readonly report_id: string;
    readonly status: 'queued' | 'running';
}

export interface SpecDryRunChangeBreakdown {
    readonly from_outcome: SpecDryRunOutcome;
    readonly to_outcome: SpecDryRunOutcome;
    readonly count: number;
    readonly cause: string;
    /** The rules that moved these traces; empty for a poller who may not read `entities`. */
    readonly rules: ReadonlyArray<string>;
    readonly example_trace_ids: ReadonlyArray<string>;
}

export interface SpecDryRunUnknown {
    readonly cause: SpecDryRunUnknownCause;
    readonly count: number;
    readonly example_trace_ids: ReadonlyArray<string>;
}

export interface SpecDryRunAffectedUser {
    readonly user_name: string;
    readonly sessions_affected: number;
}

export interface SpecDryRunOperationalImplications {
    readonly estimated_additional_hitl_per_month: number;
    readonly required_roles: ReadonlyArray<string>;
}

export interface SpecDryRunReport {
    readonly tenant: string;
    /** What a publication of the proposal would change, cut to the sections the poller may read. */
    readonly diff: PublicationDiff;
    readonly replay_window: SpecDryRunReplayWindow;
    /** `rules_unchanged` + `outcomes_unchanged` + `outcomes_changed`. A trace in `unknowns` is in none of them. */
    readonly sessions_evaluated: number;
    /** The proposal changes no rule that judged these traces, so nothing was re-evaluated. */
    readonly rules_unchanged: number;
    /** A rule that judged these traces changed, and re-evaluating it gave the outcome they had. */
    readonly outcomes_unchanged: number;
    readonly outcomes_changed: number;
    /** Record writes of the window no decision attests: no trace holds them, so none was judged. */
    readonly writes_not_replayed: number;
    readonly change_breakdown: ReadonlyArray<SpecDryRunChangeBreakdown>;
    readonly affected_users: ReadonlyArray<SpecDryRunAffectedUser>;
    readonly unknowns: ReadonlyArray<SpecDryRunUnknown>;
    readonly operational_implications: SpecDryRunOperationalImplications;
    readonly generated_at: string;
}

export interface SpecDryRunJobProgress {
    readonly traces_processed: number;
    readonly traces_total: number | null;
}

export interface SpecDryRunJobFailure {
    readonly code: string;
    readonly message: string;
}

export interface SpecDryRunJob {
    readonly tenant: string;
    readonly report_id: string;
    readonly status: SpecDryRunStatus;
    readonly progress: SpecDryRunJobProgress | null;
    readonly result: SpecDryRunReport | null;
    readonly failure: SpecDryRunJobFailure | null;
    readonly started_at: string;
    readonly completed_at: string | null;
}
