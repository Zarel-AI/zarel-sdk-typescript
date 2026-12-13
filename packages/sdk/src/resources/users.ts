// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';

/** A credential code, as issued: the code itself (shown once), its purpose and its expiry. */
export type IssuedCredentialCode = components['schemas']['IssuedCredentialCode'];

/**
 * The people the tenant knows, as identities. Their records are `records`; what
 * lives here is what sets their one password.
 */
export class UsersResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Issue a credential code for the person whose `users` record is named `userName`: an invitation
     * when they have no password yet, a reset when they have one. The code is answered once and
     * never stored — hand it to the person, who redeems it on the tenant host. Needs the
     * `issue_credential_codes` system action; never for yourself, never for the tenant's owner.
     * An attempt sent again under its `Idempotency-Key` after the first issued is refused `409
     * idempotent_write_answer_not_repeatable` (a `ZarelAPIError`): call again for a new code, which
     * voids the one before.
     */
    async issueCredentialCode(userName: string): Promise<IssuedCredentialCode> {
        return await this.client.post<IssuedCredentialCode>(
            `/runtime/users/${encodeURIComponent(userName)}/credential-codes`,
            undefined,
            { operationId: 'issueCredentialCode' },
        );
    }
}
