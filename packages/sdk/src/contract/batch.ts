// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.batch(request)
//
// Top-level infrastructure endpoint, and the accessor is its path: `POST /contract/batch` is
// `contract.batch`, as `POST /runtime/tools/call` is `runtime.tools.call`. The body is the batch envelope the server
// validates; the SDK forwards it and returns what the server produces.
//
// EVERY TYPE HERE IS DERIVED from the published schema:
//
//   - the request is `{operations: [{id, method, path, …}]}` — the validator answers
//     `batch_operations_missing` to a body without `operations`;
//   - each operation names a `path`, not a `url` — anything else is `batch_path_invalid`;
//   - BOTH the 200 and the 207 answer `{responses: [{id, status, headers, body}]}`, which is
//     not a {success,data} envelope, so the result is returned whole;
//   - a batch sent again under its `Idempotency-Key` (which the client keeps for every attempt)
//     answers `deduplicated: true` with no `responses`: no store holds them.

import type { FetchClient } from '../_internal/fetch-client';
import type {
    BatchOperationPayload,
    BatchProposedReplayPayload,
    BatchReplayPayload,
    BatchRequestPayload,
    BatchResponseItemPayload,
    BatchResponsePayload,
    PublicationProposedPayload,
} from '../generated';

/** One operation in a batch. `path`, not `url`; must begin with `/`. */
export type BatchOperation = BatchOperationPayload;

/** The batch body. The key is `operations`, and at most 50. */
export type BatchRequest = BatchRequestPayload;

/** One settled operation. `status` is a number, or the literal `'skipped'`. */
export type BatchResponseItem = BatchResponseItemPayload;

/** The batch result, returned WHOLE — this operation is not envelope-wrapped. */
export type BatchResponse = BatchResponsePayload;

/**
 * Every operation applied, and the batch waits for approval (`202`): it changes a section the
 * version in force names approvers for, and nothing of it is live until they approve `publication`.
 */
export interface BatchProposedResponse {
    readonly responses: BatchResponseItem[];
    readonly publication: PublicationProposedPayload;
}

/** A batch sent again under its key, published (`200`): the outcome and the version, no `responses`. */
export type BatchReplay = BatchReplayPayload;

/** A batch sent again under its key that waits for approval (`202`): the proposal as it was made. */
export type BatchProposedReplay = BatchProposedReplayPayload;

/** What `contract.batch` answers: a settled batch, a proposal, or the replay of either. */
export type BatchResult = BatchResponse | BatchProposedResponse | BatchReplay | BatchProposedReplay;

/** `contract.batch`: the batch endpoint, bound to the contract plane's client. */
export function batchOf(client: FetchClient): (request: BatchRequest) => Promise<BatchResult> {
    return async (request) => await client.post<BatchResult>('/contract/batch', request, { operationId: 'batchMutate' });
}
