// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// Owner/ceiling envelope introspection.
//
// Read-only mirror of `GET /contract/authorizations/ceiling`. The envelope is
// the tenant's owner role names + the contract-section and runtime-resource grants they
// hold — the ceiling a UI can compare other roles' grants against. The server
// computes it; the SDK only reads it.

import type { FetchClient } from '../_internal/fetch-client';

export type EnvelopeGrantKind = 'section' | 'runtime';

export interface EnvelopeGrant {
    readonly kind: EnvelopeGrantKind;
    /** Section name for kind='section'; the runtime resource's path (`audit/traces`, `system`) for kind='runtime'. */
    readonly target: string;
    readonly action: string;
    /** The providers a runtime grant of the envelope carries: a bound, not part of grant identity. Absent or `null` is every provider. */
    readonly providers?: ReadonlyArray<string> | null;
}

export interface OwnerCeilingEnvelope {
    readonly ownerRoleNames: ReadonlyArray<string>;
    readonly grants: ReadonlyArray<EnvelopeGrant>;
}

export class AuthorizationCeilingResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * GET /contract/authorizations/ceiling — the tenant's owner/ceiling envelope.
     * This endpoint returns the BARE `{ownerRoleNames, grants}` body (no
     * {success,data} wrapper), so it opts out of the transport unwrap.
     */
    async get(): Promise<OwnerCeilingEnvelope> {
        return await this.client.get<OwnerCeilingEnvelope>(
            '/contract/authorizations/ceiling',
            undefined,
            { operationId: 'getAuthorizationCeiling' },
        );
    }
}
