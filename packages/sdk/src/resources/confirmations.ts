// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { DirectChallengeDecision, DirectChallengeDecisionRequest, DirectChallengeList } from '../types/confirmations';

/**
 * The writes an external agent is waiting on a person's decision for, `/runtime/confirmations`. A
 * client of the MCP server can be a model, so it is handed no token: a person decides here.
 */
export class ConfirmationsResource {
    constructor(private readonly client: FetchClient) {}

    async listConfirmations(): Promise<DirectChallengeList> {
        return await this.client.get<DirectChallengeList>('/runtime/confirmations', undefined, { operationId: 'listRuntimeConfirmations' });
    }

    /** `confirm` carries the write out, and `decline` runs nothing. One decision per challenge. */
    async decideConfirmation(id: string, request: DirectChallengeDecisionRequest): Promise<DirectChallengeDecision> {
        return await this.client.post<DirectChallengeDecision>(
            `/runtime/confirmations/${encodeURIComponent(id)}`,
            request,
            { operationId: 'decideRuntimeConfirmation' },
        );
    }
}
