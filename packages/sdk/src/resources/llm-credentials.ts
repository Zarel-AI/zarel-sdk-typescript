// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * LLM credential management resource.
 *
 * Write-only on `apiKey`: `runtime.credentials.put(kind, name, body)` (kind `llm_service`) accepts
 * plaintext but no read endpoint EVER returns it. `get` / `list` return only metadata (`credential_masked` is the
 * fingerprint wrapped in dots; never the plaintext).
 *
 * Authorization: every method requires the tenant-wide `read` on
 * `credentials/llm_service` (there is no per-service grant; writes take `update` on it). The wire
 * surface returns 404 indistinguishable from "doesn't exist" when the actor is
 * unauthorized, so it does not leak which credentials exist.
 */

import { type FetchClient, localeQuery } from '../_internal/fetch-client';
import type { LocaleOptions } from '../types/locale';

export interface LlmCredentialMetadata {
    service_name: string;
    /** "••••" + last 4 chars of the plaintext fingerprint. Read-only. */
    credential_masked: string;
    created_by: string;
    updated_by: string;
    created_at: string;
    updated_at: string;
}

/**
 * One entry of the list: a LIVE declared service with its credential or none, or a stored
 * credential whose declaration is gone (`provider: null` — it can only be removed). The credential
 * fields are all `null` together when the service has no credential.
 */
export interface LlmCredentialListEntry {
    service_name: string;
    /** The declared provider, or `null` for a credential no declaration names. */
    provider: string | null;
    /**
     * The code a write through the credential door would be refused with before its body is read, or `null` when it would not:
     * `grant_required` (the caller holds no `update` on `credentials/llm_service`),
     * `produced_elsewhere` (the tenant's parent lent the service, and writes its credential),
     * `PROVIDER_NOT_ALLOWED` (outside the grant's provider bounds), `PROVIDER_NOT_SUPPORTED` (a
     * provider this deployment no longer registers) or `UNKNOWN_LLM_SERVICE` (no declaration).
     */
    set_refusal: 'grant_required' | 'produced_elsewhere' | 'PROVIDER_NOT_ALLOWED' | 'PROVIDER_NOT_SUPPORTED' | 'UNKNOWN_LLM_SERVICE' | null;
    credential_masked: string | null;
    created_by: string | null;
    updated_by: string | null;
    created_at: string | null;
    updated_at: string | null;
}

export type LlmCredentialsListResponse = LlmCredentialListEntry[];

export type LlmCredentialResponse = LlmCredentialMetadata;

export class LlmCredentialsResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Every declared service with its masked credential or none, then each credential no declaration
     * names (requires `read` on `credentials/llm_service`; an empty list without it).
     */
    async list(options?: LocaleOptions): Promise<LlmCredentialsListResponse> {
        return await this.client.get<LlmCredentialsListResponse>('/runtime/llm/credentials', localeQuery(options), { operationId: 'listLlmCredentials' });
    }

    /** Fetch masked metadata for one credential. 404 if not authorized. */
    async get(serviceName: string, options?: LocaleOptions): Promise<LlmCredentialResponse> {
        return await this.client.get<LlmCredentialResponse>(
            `/runtime/llm/credentials/${encodeURIComponent(serviceName)}`,
            localeQuery(options),
            { operationId: 'getLlmCredential' },
        );
    }

}
