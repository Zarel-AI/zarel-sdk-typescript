// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.publications.*
//
// Every publication of the tenant's contract, proposed or live. A publication that changes a
// section the version in force names approvers for waits for them: every route that publishes
// answers it `202`, as `publication`, and nothing of it is live. Its approvers approve it here,
// section by section; the last approval makes it live, or leaves it `awaiting_records` while live
// records do not fit it, until they are moved and `activate` asks again. An approver rejects it, its
// proposer withdraws it, and a publication that moves the version it was made over leaves it stale.

import { type FetchClient } from '../_internal/fetch-client';
import type { PublicationCasesPayload, PublicationDiffPayload, PublicationPlanPayload } from '../generated';
import type {
    Publication,
    PublicationActivateResult,
    PublicationApproveRequest,
    PublicationApproveResult,
    PublicationCaseRun,
    PublicationDecisionRequest,
    PublicationListParams,
    PublicationRejectRequest,
} from '../types/publications';

const BASE = '/contract/publications';
const path = (id: string, action?: string): string => `${BASE}/${encodeURIComponent(id)}${action ? `/${action}` : ''}`;

export class PublicationsResource {
    constructor(private readonly client: FetchClient) {}

    /** The tenant's publications, newest first; `status` narrows them, e.g. to the ones still `proposed`. */
    async list(params?: PublicationListParams): Promise<Publication[]> {
        const query: Record<string, string | undefined> = {};
        if (params?.status) query.status = params.status;
        if (params?.limit !== undefined) query.limit = String(params.limit);
        return await this.client.get<Publication[]>(BASE, query, { operationId: 'publicationsList' });
    }

    /**
     * How many open proposals the caller may approve now: one count, none of the publications, judged
     * by the rule an approval is. The count a bell reads.
     */
    async countPending(): Promise<{ readonly count: number }> {
        return await this.client.get<{ count: number }>(`${BASE}/pending-count`, undefined, { operationId: 'countPendingPublications' });
    }

    async get(id: string): Promise<Publication> {
        return await this.client.get<Publication>(path(id), undefined, { operationId: 'publicationGet' });
    }

    /**
     * What an open proposal would change, against the version it was made over, element by element
     * over the version model approval reads; only the changes of sections the caller may read.
     */
    async diff(id: string): Promise<PublicationDiffPayload> {
        return await this.client.get<PublicationDiffPayload>(path(id, 'diff'), undefined, { operationId: 'publicationDiff' });
    }

    /**
     * The plan the publication was made with — what it changes and what that does to the records,
     * approval requests and runs that exist, as of `counted_at` — which is what an approval of it
     * approves. Stored once and never recomputed; only what the caller may read.
     */
    async plan(id: string): Promise<PublicationPlanPayload> {
        return await this.client.get<PublicationPlanPayload>(path(id, 'plan'), undefined, { operationId: 'publicationPlan' });
    }

    /**
     * What the refused writes marked as cases come to under the publication; `null` when nothing was marked.
     * An approval waits for `status: 'completed'` (`409 publication_cases_pending`) and for nothing the results say.
     */
    async cases(id: string): Promise<PublicationCaseRun | null> {
        return (await this.client.get<PublicationCasesPayload>(path(id, 'cases'), undefined, { operationId: 'publicationCases' })).run;
    }

    /** Start again a run of its cases that `failed` or was `cancelled`: its proposer, or an approver of it, may. */
    async runCasesAgain(id: string): Promise<Publication> {
        return (await this.client.post<{ publication: Publication }>(path(id, 'cases/runs'), undefined, { operationId: 'publicationCasesRun' })).publication;
    }

    /**
     * Approve the sections the caller may; `live` says whether it was the last approval and the publication went live.
     * The last approval of one whose live records do not fit it leaves it `awaiting_records` ({@link activate}).
     */
    async approve(id: string, request: PublicationApproveRequest = {}): Promise<PublicationApproveResult> {
        return await this.client.post<PublicationApproveResult>(path(id, 'approvals'), request, { operationId: 'publicationApprove' });
    }

    /**
     * Ask again for the go-live of a publication `awaiting_records`, once they were moved by ordinary writes: its
     * proposer may, and whoever approved it. While one does not fit, `live` is `false` and `awaited_records` says what remains.
     */
    async activate(id: string): Promise<PublicationActivateResult> {
        return await this.client.post<PublicationActivateResult>(path(id, 'activations'), undefined, { operationId: 'publicationActivate' });
    }

    async reject(id: string, request: PublicationRejectRequest = {}): Promise<Publication> {
        return await this.decide(id, { status: 'rejected', ...(request.reason !== undefined ? { reason: request.reason } : {}) });
    }

    /** Withdraw a proposal the caller made, waiting for its approvals or for its records. */
    async withdraw(id: string): Promise<Publication> {
        return await this.decide(id, { status: 'withdrawn' });
    }

    private async decide(id: string, request: PublicationDecisionRequest): Promise<Publication> {
        return await this.client.patch<Publication>(path(id), request, { operationId: 'publicationDecide' });
    }
}
