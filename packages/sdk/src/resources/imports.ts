// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { SnapshotImportRequest } from '../types/imports';
import type { WriteJob } from './write-jobs';

export class ImportsResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Import a tenant snapshot, as a job: the file is staged and the job that carries it out is answered
     * (`202`), read again by `client.jobs.get(id)` until it settles. Sent again under its `Idempotency-Key`
     * after a `5xx`, a timeout or a lost connection, it creates no second job and answers the first one as it
     * now stands.
     */
    async snapshot(request: SnapshotImportRequest): Promise<WriteJob> {
        return await this.client.post<WriteJob>('/runtime/imports/snapshot', request, { operationId: 'runtimeImportsSnapshot' });
    }

    /**
     * Export the tenant's records as the body {@link snapshot} takes (`GET /runtime/exports/snapshot`): what is
     * exported always imports. A tenant whose snapshot would exceed what an import accepts is refused (`413`),
     * never answered truncated.
     */
    async exportSnapshot(): Promise<SnapshotImportRequest> {
        return await this.client.get<SnapshotImportRequest>('/runtime/exports/snapshot', undefined, { operationId: 'runtimeExportsSnapshot' });
    }
}

type WriteJobItem = NonNullable<WriteJob['result']>[number];

/** A refused role assignment's principal and each role it did not grant with the refusing rule's code; nothing for any other item. */
function refusedRolesOf(item: WriteJobItem): string {
    const parts = [
        ...(item.principal === undefined ? [] : [`principal ${item.principal}`]),
        ...(item.refusals ?? []).map((refusal) => `role ${refusal.role_name}: ${refusal.reason}`),
    ];
    return parts.length === 0 ? '' : ` (${parts.join('; ')})`;
}

/**
 * What a settled snapshot import refused, one sentence per failed item: the item's place in the file, the
 * refusal's code and its fixed message (never a value), and for a refused role assignment whom it was for and
 * each role it did not grant with the refusing rule's code. Empty exactly when the job `succeeded` and no item
 * failed — a refused role assignment is reported by its item, and the job goes on.
 */
export function snapshotImportRefusals(job: WriteJob): string[] {
    const refused = (job.result ?? []).filter((item) => item.status === 'failed')
        .map((item) => `item ${item.index}${item.entity_name === undefined ? '' : ` (${item.entity_name})`}: ${item.error_code ?? 'refused'}${item.error === undefined ? '' : ` — ${item.error}`}${refusedRolesOf(item)}`);
    if (job.state === 'failed' && refused.length === 0) return [`the job failed: ${job.failure_code ?? 'write_job_failed'}`];
    return refused;
}
