// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';

/**
 * A write carried out as a job (`GET /runtime/jobs/{id}`): what it carries out, where it stands, and once
 * it settled (`succeeded` or `failed`) how it ended. A write whose duration has no known bound answers one.
 */
export type WriteJob = components['schemas']['WriteJob'];

/** The jobs the caller's writes are carried out as; only the caller who started one reads it. */
export class WriteJobsResource {
    constructor(private readonly client: FetchClient) {}

    /** The job `id` as it stands now. Read it again until its `state` is `succeeded` or `failed`. */
    async get(id: string): Promise<WriteJob> {
        return await this.client.get<WriteJob>(`/runtime/jobs/${encodeURIComponent(id)}`, undefined, { operationId: 'getWriteJob' });
    }

    /**
     * `job` as it stands once it has settled (`succeeded` or `failed`): read again every `pollMs` until it does,
     * for a caller that needs the outcome of a write it started (a seed, a CLI command). Throws when it has not
     * settled within `timeoutMs`; the job goes on, and `get` reads it later.
     */
    async settle(job: WriteJob, options: { readonly pollMs?: number; readonly timeoutMs?: number } = {}): Promise<WriteJob> {
        const { pollMs = 500, timeoutMs = 10 * 60_000 } = options;
        const deadline = Date.now() + timeoutMs;
        let current = job;
        while (current.state === 'queued' || current.state === 'running') {
            if (Date.now() >= deadline) throw new Error(`Job ${job.id} had not settled after ${timeoutMs} ms (state: ${current.state}).`);
            await new Promise<void>((resolve) => setTimeout(resolve, pollMs));
            current = await this.get(job.id);
        }
        return current;
    }
}
