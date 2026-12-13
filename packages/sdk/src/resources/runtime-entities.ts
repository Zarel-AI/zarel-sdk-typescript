// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { WriteJob } from './write-jobs';

/**
 * Runtime-plane entity operations.
 *
 * Only `recompute` lives here, and deliberately so: entity and
 * field AUTHORING live on the contract plane (`client.contract.entities`), because
 * those mutate contract state. Recompute mutates records, so it is a
 * runtime-plane verb and shares both behaviour and authorization with the MCP
 * `recompute_entity` tool.
 */
export class RuntimeEntitiesResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Recompute the derived fields of every record of an entity. It runs as a job, which this answers
     * as it stands when it was accepted: read it again with `client.runtime.jobs.get(job.id)`.
     */
    async recompute(entityName: string): Promise<WriteJob> {
        return await this.client.post<WriteJob>(
            `/runtime/entities/${encodeURIComponent(entityName)}/recompute`,
            undefined,
            { operationId: 'recomputeEntity' },
        );
    }
}
