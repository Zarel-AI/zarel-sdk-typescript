// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';

/** Whether the tenant lets people register themselves on its sign-in pages. */
export type RegistrationStatus = components['schemas']['RegistrationStatusResponse']['data'];

/**
 * The tenant's registration, as a page that offers it needs to know it.
 *
 *   client.runtime.registration.status()   → GET /runtime/registration
 *
 * The answer is the check the tenant's identity provider makes before it registers anyone, so a
 * "register" link offered on `open: false` is one the provider refuses with `registration_disabled`.
 * Any verified principal may read it, the anonymous session included: `Zarel.anonymous(…)` reads it
 * with no account.
 */
export class RegistrationResource {
    public constructor(private readonly client: FetchClient) {}

    public async status(): Promise<RegistrationStatus> {
        const body = await this.client.get<components['schemas']['RegistrationStatusResponse']>(
            '/runtime/registration', undefined, { operationId: 'getRegistrationStatus' },
        );
        return body.data;
    }
}
