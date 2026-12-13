// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Identity upstream client-secret resource.
 *
 * The client secret of an identity upstream the tenant's contract declares (`identity.upstreams[]`)
 * is the tenant's own secret, keyed to the declaration's `name`. The server binds it to the ISSUER
 * that declaration names when it is stored, and the tenant's identity provider offers the upstream
 * only while the declaration still names that issuer — change the issuer (or the Microsoft
 * directory) and store the secret again. Write-only: `put` accepts the secret, and `get` / `list`
 * return masked metadata only.
 *
 * Authorization: the `manage_credentials` runtime system action. The wire surface returns 404
 * indistinguishable from "not configured" when unauthorized, and an empty list from `list`.
 */

import { type FetchClient, localeQuery } from '../_internal/fetch-client';
import type { LocaleOptions } from '../types/locale';

export interface IdentityUpstreamCredentialMetadata {
    /** The declared `identity.upstreams[].name` this client secret keys to. */
    name: string;
    /** "••••" + the credential fingerprint. Read-only; never the secret. */
    credential_masked: string;
    created_by: string;
    updated_by: string;
    created_at: string;
    updated_at: string;
}

export type IdentityUpstreamCredentialsListResponse = IdentityUpstreamCredentialMetadata[];

export type IdentityUpstreamCredentialResponse = IdentityUpstreamCredentialMetadata;

/** The client secret, and nothing else: the issuer it is bound to is the declaration's. */
export interface IdentityUpstreamCredentialPutInput {
    client_secret: string;
}

export class IdentityUpstreamCredentialsResource {
    constructor(private readonly client: FetchClient) {}

    /** List masked metadata for every stored upstream client secret. */
    async list(options?: LocaleOptions): Promise<IdentityUpstreamCredentialsListResponse> {
        return await this.client.get<IdentityUpstreamCredentialsListResponse>(
            '/runtime/identity/upstream-credentials',
            localeQuery(options),
            { operationId: 'listIdentityUpstreamCredentials' },
        );
    }

    /** Fetch masked metadata for one upstream's client secret. 404 if not authorized / not configured. */
    async get(name: string, options?: LocaleOptions): Promise<IdentityUpstreamCredentialResponse> {
        return await this.client.get<IdentityUpstreamCredentialResponse>(
            `/runtime/identity/upstream-credentials/${encodeURIComponent(name)}`,
            localeQuery(options),
            { operationId: 'getIdentityUpstreamCredential' },
        );
    }

    /** Store / replace a declared upstream's client secret, bound to the issuer it declares now. `null` when a retry of this request under its `Idempotency-Key` finds the credential the first attempt set already removed. */
    async put(name: string, input: IdentityUpstreamCredentialPutInput): Promise<IdentityUpstreamCredentialResponse | null> {
        return await this.client.put<IdentityUpstreamCredentialResponse | null>(
            `/runtime/identity/upstream-credentials/${encodeURIComponent(name)}`,
            { client_secret: input.client_secret },
            { operationId: 'setIdentityUpstreamCredential' },
        );
    }

    /** Remove an upstream's client secret (its material is wiped); the upstream is no longer offered. */
    async delete(name: string): Promise<void> {
        await this.client.del(
            `/runtime/identity/upstream-credentials/${encodeURIComponent(name)}`,
            { operationId: 'deleteIdentityUpstreamCredential' },
        );
    }
}
