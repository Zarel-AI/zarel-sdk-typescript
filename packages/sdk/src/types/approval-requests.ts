// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// ── Approval Requests ─────────────────────────────────────────────────
//
// EVERY TYPE HERE IS DERIVED from the runtime API's OpenAPI document (through
// `generated/runtime.ts`), so there is one description of the wire:
//   /runtime/approval-requests  (mutable)
//
// An optional key with no value is ABSENT from the response, not `null`.

import type {
    ApprovalRequestListPayload,
    ApprovalRequestPayload,
    ApprovalRequestCreateBodyPayload,
    ApprovalRequestResolveBodyPayload,
    ApprovalRequestStatusPayload,
} from '../generated';

/** `pending | approved | rejected` — the generated union off the published enum. */
export type ApprovalRequestStatus = ApprovalRequestStatusPayload;

export interface ApprovalRequestListParams {
    status?: ApprovalRequestStatus;
    /**
     * Filter to requests whose `required_roles` intersect with any of the
     * supplied roles. Serialized as repeated query parameters.
     */
    roles?: string[];
}

/** A requested transition awaiting a decision. `approval_request_id`, not `id`. */
export type ApprovalRequestItem = ApprovalRequestPayload;
export type ApprovalRequestListResponse = ApprovalRequestListPayload;
export type ApprovalRequestResponse = ApprovalRequestItem;

/**
 * DERIVED from the runtime API's OpenAPI document, like everything else here.
 *
 * IT CARRIES NEITHER `flow_instance_id` NOR `instance_id` NOR `required_roles`. All three name
 * something the SERVER owns — the run a request is linked to, the machine it is about, and the
 * set that decides who may resolve it — and the route refuses each BY NAME with a 400.
 */
export type ApprovalRequestCreateBody = ApprovalRequestCreateBodyPayload;

/**
 * What the PATCH accepts, DERIVED from the published schema like everything else here. At
 * least one key is required — a body carrying none is refused *"patch body requires at least
 * one mutable field"*.
 *
 * `status`, not `decision`, and only `approved` or `rejected`: a resolution goes through
 * approval (the approver's authority is checked, the transition's rules are re-checked when it
 * commits, and a waiting flow resumes in the same transaction). `pending` is an outcome rather
 * than a request, and the route refuses it.
 *
 * There is no `resolved_by` or `resolved_at`: the approver is the authenticated caller and the
 * decision is dated by the server, so the route refuses both.
 */
export type ApprovalRequestPatchBody = ApprovalRequestResolveBodyPayload;

/**
 * What `resolveApprovalRequest()` takes: the wire body, whose `status` is required.
 *
 * The method used to narrow a wire that accepted a note-only patch. The wire no longer does:
 * notes are recorded with the decision and chained as a digest beside it, so a PATCH without
 * `status` is refused — and this is the published body as it stands.
 */
export type ApprovalRequestResolveInput = ApprovalRequestPatchBody;

/** The resolved request, in the same shape `GET` answers. */
export type ApprovalRequestPatchResponse = ApprovalRequestItem;
