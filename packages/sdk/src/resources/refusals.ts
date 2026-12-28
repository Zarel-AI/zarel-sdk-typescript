// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { RefusalGroupPayload, RefusalListPayload, RefusedWriteCaseBodyPayload, RefusedWriteCasePayload } from '../generated';

/** What was refused in a window, grouped by what refused it. */
export type RefusalList = RefusalListPayload;
export type RefusalGroup = RefusalGroupPayload;
/** A refused write marked as a case, and what is expected of it. */
export type RefusedWriteCase = RefusedWriteCasePayload;
export type RefusedWriteExpectation = RefusedWriteCaseBodyPayload['expected'];

/** ISO date-times; the last 30 days when absent, 90 at most. */
export interface RefusalListParams {
    readonly from?: string;
    readonly to?: string;
}

const BASE = '/runtime/refusals';

/**
 * What the tenant's contract refused and what the agent could not do.
 *
 *   client.runtime.refusals.list()                      → GET /runtime/refusals
 *   client.runtime.refusals.cases()                     → GET /runtime/refusals/cases
 *   client.runtime.refusals.mark(verdictId, expected)   → PUT /runtime/refusals/{verdict_id}/case
 *   client.runtime.refusals.unmark(verdictId)           → DELETE /runtime/refusals/{verdict_id}/case
 *
 * The reads need `read` on `audit/traces`; marking needs `update` on `audit/refusals`. A marked write is run under every later proposal of
 * the contract: `client.contract.publications.cases(id)` answers what it comes to.
 */
export class RefusalsResource {
    public constructor(private readonly client: FetchClient) {}

    async list(params?: RefusalListParams): Promise<RefusalList> {
        const query: Record<string, string | undefined> = {};
        if (params?.from !== undefined) query.from = params.from;
        if (params?.to !== undefined) query.to = params.to;
        return await this.client.get<RefusalList>(BASE, query, { operationId: 'listRefusals' });
    }

    async cases(): Promise<RefusedWriteCase[]> {
        return (await this.client.get<{ cases: RefusedWriteCase[] }>(`${BASE}/cases`, undefined, { operationId: 'listRefusedWriteCases' })).cases;
    }

    /** Only a refused write whose proposed values are still kept: `422 refusal_not_markable` otherwise. */
    async mark(verdictId: string, expected: RefusedWriteExpectation): Promise<RefusedWriteCase> {
        const body: RefusedWriteCaseBodyPayload = { expected };
        return await this.client.put<RefusedWriteCase>(`${BASE}/${encodeURIComponent(verdictId)}/case`, body, { operationId: 'markRefusedWrite' });
    }

    async unmark(verdictId: string): Promise<void> {
        await this.client.del(`${BASE}/${encodeURIComponent(verdictId)}/case`, { operationId: 'unmarkRefusedWrite' });
    }
}
