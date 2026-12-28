// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// ── Publications ──────────────────────────────────────────────────────
//
// EVERY TYPE HERE IS DERIVED from the contract API's OpenAPI document (through
// `generated/contract.ts`), so there is one description of the wire:
//   /contract/publications
//
// A publication that changes a section the version in force names approvers for is not live: it
// waits for them, and every route that publishes answers `202` with it as `publication`.

import type {
    AwaitedRecordsPayload,
    PublicationActivateResultPayload,
    PublicationApproveRequestPayload,
    PublicationApproveResultPayload,
    PublicationCaseResultPayload,
    PublicationCaseRunPayload,
    PublicationChangePayload,
    PublicationDiffPayload,
    PublicationPayload,
    PublicationPlanPayload,
    PublicationPreviewPayload,
    PublicationProposedPayload,
    PublicationDecisionRequestPayload,
    PublicationStatusPayload,
    SectionApprovalModePayload,
} from '../generated';

/** `proposed | awaiting_records | approved | rejected | withdrawn | stale` — the generated union off the published enum. */
export type PublicationStatus = PublicationStatusPayload;

/** `four_eyes`: approved by someone other than the proposer; `sole_principal`: by the proposer, the only one who may. */
export type SectionApprovalMode = SectionApprovalModePayload;

/** A publication of the contract, proposed or live: what it needs, what it holds, who proposed and decided it. */
export type Publication = PublicationPayload;

/**
 * What a publication would change: the version it would make live against the version in force,
 * over the canonical version model approval reads. An open proposal's diff, the caller's draft's and
 * a document's (`contract.spec.diff`) all answer it.
 */
export type PublicationDiff = PublicationDiffPayload;

/**
 * A document's diff (`contract.spec.diff`), and the `base` it was read over: the token a publication
 * of what was reviewed sends back as `expected_base`, so one that moved the version, its labels or a
 * row a document declares since is refused rather than overwritten.
 */
export type PublicationPreview = PublicationPreviewPayload;

/**
 * The plan a publication was made with (ADR-0150 D2): its changes by section, path and kind, and
 * what the probes counted of the data they reach — codes and counts only, each finding told in its
 * code's sentence. What an approval of it approves.
 */
export type PublicationPlan = PublicationPlanPayload;

/** What one marked refusal comes to under a publication, against what was expected of it. */
export type PublicationCaseResult = PublicationCaseResultPayload;

/** The last run of the cases marked when a publication was proposed; an approval waits for it to complete. */
export type PublicationCaseRun = PublicationCaseRunPayload;

/** One element a publication adds, removes or modifies, filed under the section whose approvers it waits for. */
export type PublicationChange = PublicationChangePayload;

/** A publication that waits for approval, as a publishing route answers it with `202`. */
export type PublicationProposed = PublicationProposedPayload;

export interface PublicationListParams {
    status?: PublicationStatus;
    limit?: number;
}

/** `sections`: the ones to approve; absent approves every one the caller may. */
export type PublicationApproveRequest = PublicationApproveRequestPayload;

/** The publication after the approval, and whether it was the last one needed and went live. */
export type PublicationApproveResult = PublicationApproveResultPayload;

/** What a publication `awaiting_records` waits for: the live records that do not fit it, by declaration, as counts. */
export type AwaitedRecords = AwaitedRecordsPayload;

/** The publication after its go-live was asked for again, and whether it went live. */
export type PublicationActivateResult = PublicationActivateResultPayload;

/** The status a person sets on an open proposal: `rejected` (an approver, with an optional reason) or `withdrawn` (its proposer). */
export type PublicationDecisionRequest = PublicationDecisionRequestPayload;

/** What rejecting a proposal may say. */
export interface PublicationRejectRequest {
    reason?: string;
}
