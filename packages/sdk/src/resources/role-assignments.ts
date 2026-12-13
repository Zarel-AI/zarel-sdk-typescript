// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { type FetchClient, localeQuery } from '../_internal/fetch-client';
import type { RoleAssignRequest } from '../types/platform';
import type { LocaleOptions } from '../types/locale';
import type { RoleAssignmentListPayload, RoleAssignmentPayload } from '../generated';
import type { ApprovalRequestItem } from '../types/approval-requests';

/**
 * A grant of a role that approves a section of the contract waits for that section's current
 * approvers (`202`): nothing is granted yet, and this is the approval request that holds the grant.
 */
export interface RoleAssignmentPending {
    readonly approval_request: ApprovalRequestItem;
}

/**
 * Role assignments (runtime-scope, resource-shaped): CRUD over
 * `/runtime/roles/assignments`.
 */
export class RoleAssignmentsResource {
    constructor(private readonly client: FetchClient) {}

    async list(options?: LocaleOptions): Promise<RoleAssignmentListPayload> {
        return await this.client.get<RoleAssignmentListPayload>('/runtime/roles/assignments', localeQuery(options), { operationId: 'listRoleAssignments' });
    }

    /**
     * Assign a role to a user (canonical POST).
     *
     * The SDK input shape uses `target_user_name` to distinguish the
     * grantee from the calling actor; the API takes `user_name`, so the
     * body is mapped here at the wire boundary.
     *
     * A role that approves a section of the contract is not granted at once: the answer is the
     * approval request that waits for that section's approvers (`approval_request`).
     */
    async create(request: RoleAssignRequest): Promise<RoleAssignmentPayload | RoleAssignmentPending> {
        return await this.client.post<RoleAssignmentPayload | RoleAssignmentPending>('/runtime/roles/assignments', {
            user_name: request.target_user_name,
            role_name: request.role_name,
            ...(request.expires_at !== undefined ? { expires_at: request.expires_at } : {}),
        }, { operationId: 'createRoleAssignment' });
    }

    /**
     * Change when a HELD role assignment ends (PATCH by composite natural key); `null` makes it
     * permanent. A `create` of a role the user already holds is refused 409 `assignment_held` and
     * changes nothing, so this is how an expiry is extended, shortened or removed. Only an
     * assignment that currently grants its role is changed: one that expired or was deactivated is
     * a 404, and `create` gives it again, as a new grant.
     */
    async update(userName: string, roleName: string, change: { readonly expires_at: string | null }): Promise<RoleAssignmentPayload> {
        return await this.client.patch<RoleAssignmentPayload>(
            `/runtime/roles/assignments/${encodeURIComponent(userName)}/${encodeURIComponent(roleName)}`,
            { expires_at: change.expires_at },
            { operationId: 'updateRoleAssignment' },
        );
    }

    /**
     * Revoke a role assignment (canonical DELETE by composite natural key).
     */
    async delete(userName: string, roleName: string): Promise<void> {
        await this.client.del(
            `/runtime/roles/assignments/${encodeURIComponent(userName)}/${encodeURIComponent(roleName)}`,
            { operationId: 'deleteRoleAssignment' },
        );
    }
}
