// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The caller's own connections to person-run external MCP servers (ADR-0152 D2): servers declared
 * `auth: { as: person, type: authorization_code }`, which each person connects to once, on the third
 * party's own authorization server.
 *
 * `start` answers the URL to send the person's browser to; the authorization server sends it back to
 * the Desk's callback page, which hands what it carried to `finish` on the same person's token. A
 * connection is the person's alone: there is no call that names another person, and no token is ever
 * returned.
 */

import type { FetchClient } from '../_internal/fetch-client';

export interface McpConnection {
    /** The declared `mcp_servers[].namespace` the connection is to. */
    namespace: string;
    /** The authorization server that issued the connection's tokens. */
    issuer: string;
    /** The scopes granted, when the authorization server said. */
    scopes: string[] | null;
    created_at: string;
}

export interface McpConnectionStart {
    /** Where the person's browser goes to consent. */
    authorization_url: string;
    /** When the start can no longer be finished. */
    expires_at: string;
}

/** What the authorization response carried back to the callback page. */
export interface McpConnectionCallbackInput {
    code: string;
    state: string;
    /** RFC 9207's `iss`, when the response carried it. */
    iss?: string;
}

export class McpConnectionsResource {
    constructor(private readonly client: FetchClient) {}

    /** The caller's own connections. */
    async list(): Promise<McpConnection[]> {
        return await this.client.get<McpConnection[]>('/runtime/mcp/connections', undefined, { operationId: 'listMcpConnections' });
    }

    /**
     * Start the caller's connection to a server: answers the authorization URL, and spends every
     * earlier start of the caller's to it. An attempt sent again under its `Idempotency-Key` after
     * the first started is refused `409 idempotent_write_answer_not_repeatable` (a `ZarelAPIError`):
     * call again for a new start.
     */
    async start(namespace: string): Promise<McpConnectionStart> {
        return await this.client.post<McpConnectionStart>(
            `/runtime/mcp/connections/${encodeURIComponent(namespace)}`,
            undefined,
            { operationId: 'startMcpConnection' },
        );
    }

    /**
     * Finish the caller's own start with what the authorization response carried. `null` when a retry
     * of this request under its `Idempotency-Key` finds the connection the first attempt made already
     * revoked or replaced.
     */
    async finish(namespace: string, input: McpConnectionCallbackInput): Promise<McpConnection | null> {
        return await this.client.post<McpConnection | null>(
            `/runtime/mcp/connections/${encodeURIComponent(namespace)}/callback`,
            { code: input.code, state: input.state, ...(input.iss !== undefined ? { iss: input.iss } : {}) },
            { operationId: 'finishMcpConnection' },
        );
    }

    /** Revoke the caller's own connection to a server. */
    async delete(namespace: string): Promise<void> {
        await this.client.del(`/runtime/mcp/connections/${encodeURIComponent(namespace)}`, { operationId: 'deleteMcpConnection' });
    }
}
