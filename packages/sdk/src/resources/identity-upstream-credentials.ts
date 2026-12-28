// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Identity upstream registration resource.
 *
 * The client the tenant registered at an identity upstream its contract declares
 * (`identity.upstreams[]`), its id and its secret, is ONE registration of the tenant's, keyed to the
 * declaration's `name`; the contract names the upstream and never its client. The server binds it to
 * the ISSUER that declaration names when it is stored, and the tenant's identity provider offers the
 * upstream only while the declaration still names that issuer — change the issuer (or the Microsoft
 * directory) and store the registration again. The secret is write-only: it is written through
 * `runtime.credentials.put(kind, name, body)` (kind `identity_upstream`), and `get` / `list` return masked metadata with the client id, which is public.
 *
 * Authorization: `read` on `credentials/identity_upstream` (writes take `update` on it). The wire surface returns 404
 * indistinguishable from "not configured" when unauthorized, and an empty list from `list`.
 */

import { type FetchClient, localeQuery } from '../_internal/fetch-client';
import type { LocaleOptions } from '../types/locale';

export interface IdentityUpstreamCredentialMetadata {
    /** The declared `identity.upstreams[].name` this registration keys to. */
    name: string;
    /** The registration's client id, which is public (it travels in the authorize URL). */
    client_id: string;
    /** "••••" + the credential fingerprint. Read-only; never the secret. */
    credential_masked: string;
    created_by: string;
    updated_by: string;
    created_at: string;
    updated_at: string;
}

export type IdentityUpstreamCredentialsListResponse = IdentityUpstreamCredentialMetadata[];

export type IdentityUpstreamCredentialResponse = IdentityUpstreamCredentialMetadata;

export class IdentityUpstreamCredentialsResource {
    constructor(private readonly client: FetchClient) {}

    /** List masked metadata for every stored upstream registration. */
    async list(options?: LocaleOptions): Promise<IdentityUpstreamCredentialsListResponse> {
        return await this.client.get<IdentityUpstreamCredentialsListResponse>(
            '/runtime/identity/upstream-credentials',
            localeQuery(options),
            { operationId: 'listIdentityUpstreamCredentials' },
        );
    }

    /** Fetch masked metadata for one upstream's registration. 404 if not authorized / not configured. */
    async get(name: string, options?: LocaleOptions): Promise<IdentityUpstreamCredentialResponse> {
        return await this.client.get<IdentityUpstreamCredentialResponse>(
            `/runtime/identity/upstream-credentials/${encodeURIComponent(name)}`,
            localeQuery(options),
            { operationId: 'getIdentityUpstreamCredential' },
        );
    }

}
