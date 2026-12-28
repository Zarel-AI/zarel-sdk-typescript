// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';

/** The tenant's anonymous session: a short-lived party token for `anonymous`, which holds `public`. */
export type AnonymousSession = components['schemas']['AnonymousSessionResponse']['data'];

/**
 * The tenant's sessions that need no credential.
 *
 *   client.runtime.session.anonymous()   → GET /auth/anonymous
 *
 * The operation declares `security: []`, so the transport sends no credential for it and requires
 * none: a client built with no token can open one. What the session may read is what the tenant's
 * contract grants to `public` — for a third party, typically `read` on `audit/checkpoints` and `read` on `audit/coverage`.
 * `Zarel.anonymous(…)` builds a client that opens and renews it on its own.
 */
export class SessionResource {
    public constructor(private readonly client: FetchClient) {}

    public async anonymous(): Promise<AnonymousSession> {
        const body = await this.client.get<components['schemas']['AnonymousSessionResponse']>(
            '/auth/anonymous', undefined, { operationId: 'getAnonymousSession' },
        );
        return body.data;
    }
}
