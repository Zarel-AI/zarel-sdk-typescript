// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { ClientConfirmationDecision, ClientConfirmationDecisionRequest, ClientConfirmationList } from '../types/confirmations';

/**
 * The confirmations of the writes an MCP client is waiting on the person it acts for, `/runtime/confirmations`.
 * A client of the MCP server can be a model, so it is handed no token: the person confirms or declines here, and
 * nobody else sees or decides it.
 */
export class ConfirmationsResource {
    constructor(private readonly client: FetchClient) {}

    async listConfirmations(): Promise<ClientConfirmationList> {
        return await this.client.get<ClientConfirmationList>('/runtime/confirmations', undefined, { operationId: 'listRuntimeConfirmations' });
    }

    /** `confirm` carries the write out as the caller, and `decline` runs nothing. One decision per confirmation. */
    async decideConfirmation(id: string, request: ClientConfirmationDecisionRequest): Promise<ClientConfirmationDecision> {
        return await this.client.post<ClientConfirmationDecision>(
            `/runtime/confirmations/${encodeURIComponent(id)}`,
            request,
            { operationId: 'decideRuntimeConfirmation' },
        );
    }
}
