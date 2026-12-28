// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * External MCP server credential resource.
 *
 * The bearer token an external MCP server receives is the tenant's own secret, keyed to the
 * declaration's `namespace`. The server binds it to the ORIGIN of that declaration's `url` when it
 * is stored, and the runtime sends it only while the declaration still names that origin — change
 * the URL and store the token again. Write-only: the token is written through `runtime.credentials.put(kind, name, body)`
 * (kind `mcp_server`), and `get` / `list` return masked metadata only.
 *
 * Authorization: `read` on `credentials/mcp_server` (writes take `update` on it). The wire surface returns 404
 * indistinguishable from "not configured" when unauthorized, and an empty list from `list`.
 */

import { type FetchClient, localeQuery } from '../_internal/fetch-client';
import type { LocaleOptions } from '../types/locale';

export interface McpCredentialMetadata {
    /** The declared `mcp_servers[].namespace` this credential keys to. */
    namespace: string;
    /** A person-run server's registered OAuth client id, which is public; `null` for a tenant-run server's bearer token. */
    client_id: string | null;
    /** "••••" + the credential fingerprint. Read-only; never the secret. */
    credential_masked: string;
    created_by: string;
    updated_by: string;
    created_at: string;
    updated_at: string;
}

export type McpCredentialsListResponse = McpCredentialMetadata[];

export type McpCredentialResponse = McpCredentialMetadata;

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

}
