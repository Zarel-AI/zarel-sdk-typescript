// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * External MCP server credential resource.
 *
 * The bearer token an external MCP server receives is the tenant's own secret, keyed to the
 * declaration's `namespace`. The server binds it to the ORIGIN of that declaration's `url` when it
 * is stored, and the runtime sends it only while the declaration still names that origin — change
 * the URL and store the token again. Write-only: `put` accepts the token, and `get` / `list` return
 * masked metadata only.
 *
 * Authorization: the `manage_credentials` runtime system action. The wire surface returns 404
 * indistinguishable from "not configured" when unauthorized, and an empty list from `list`.
 */

import { type FetchClient, localeQuery } from '../_internal/fetch-client';
import type { LocaleOptions } from '../types/locale';

export interface McpCredentialMetadata {
    /** The declared `mcp_servers[].namespace` this credential keys to. */
    namespace: string;
    /** "••••" + the credential fingerprint. Read-only; never the secret. */
    credential_masked: string;
    created_by: string;
    updated_by: string;
    created_at: string;
    updated_at: string;
}

export type McpCredentialsListResponse = McpCredentialMetadata[];

export type McpCredentialResponse = McpCredentialMetadata;

/**
 * What a server's declaration takes, and nothing else: the origin it is bound to is the declaration's.
 * A tenant-run server (`as: tenant`) takes its bearer `token`. A person-run server that authenticates
 * a client of the tenant's at the third party — `token_exchange`, or `authorization_code` with
 * `registration: pre_registered` (ADR-0152 D2, D3) — takes that client and the issuer it was
 * registered with.
 */
export type McpCredentialPutInput =
    | { token: string }
    | { client_id: string; client_secret: string; issuer: string };

export class McpCredentialsResource {
    constructor(private readonly client: FetchClient) {}

    /** List masked metadata for every stored MCP server credential. */
    async list(options?: LocaleOptions): Promise<McpCredentialsListResponse> {
        return await this.client.get<McpCredentialsListResponse>('/runtime/mcp/credentials', localeQuery(options), { operationId: 'listMcpCredentials' });
    }

    /** Fetch masked metadata for one server's credential. 404 if not authorized / not configured. */
    async get(namespace: string, options?: LocaleOptions): Promise<McpCredentialResponse> {
        return await this.client.get<McpCredentialResponse>(
            `/runtime/mcp/credentials/${encodeURIComponent(namespace)}`,
            localeQuery(options),
            { operationId: 'getMcpCredential' },
        );
    }

    /** Store / replace a declared server's credential, bound to the origin of its current `url`. `null` when a retry of this request under its `Idempotency-Key` finds the credential the first attempt set already removed. */
    async put(namespace: string, input: McpCredentialPutInput): Promise<McpCredentialResponse | null> {
        return await this.client.put<McpCredentialResponse | null>(
            `/runtime/mcp/credentials/${encodeURIComponent(namespace)}`,
            'token' in input
                ? { token: input.token }
                : { client_id: input.client_id, client_secret: input.client_secret, issuer: input.issuer },
            { operationId: 'setMcpCredential' },
        );
    }

    /** Remove a server's credential (its secret is wiped). */
    async delete(namespace: string): Promise<void> {
        await this.client.del(`/runtime/mcp/credentials/${encodeURIComponent(namespace)}`, { operationId: 'deleteMcpCredential' });
    }
}
