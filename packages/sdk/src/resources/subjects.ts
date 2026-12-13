// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';

/** The subject an erasure destroyed the key of, named by its record. */
export type SubjectErased = components['schemas']['SubjectErased'];

/** The tenant's data subjects: the ones its contract declares, and each person its contract binds to none (`users`). Their records are `records`. */
export class SubjectsResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Erase the data subject whose record is `entity` #`id`, by destroying the key their `personal`
     * values are sealed under, which nothing undoes. Needs the `erase_subject` system action.
     * A person erased so can no longer sign in. The tenant's owner is refused with `409 tenant_owner`.
     * Idempotent: a retry finishes what an interrupted erasure left.
     */
    async erase(entity: string, id: number): Promise<SubjectErased> {
        return await this.client.post<SubjectErased>(
            `/runtime/subjects/${encodeURIComponent(entity)}/${id}/erasure`,
            undefined,
            { operationId: 'eraseSubject' },
        );
    }
}
