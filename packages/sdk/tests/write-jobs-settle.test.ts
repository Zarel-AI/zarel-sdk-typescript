// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { describe, expect, it, jest } from '@jest/globals';
import { WriteJobsResource, type WriteJob } from '../src/resources/write-jobs';
import type { FetchClient } from '../src/_internal/fetch-client';

const job = (state: WriteJob['state']): WriteJob => ({ id: 'j1', state }) as WriteJob;

function resourceReading(states: WriteJob['state'][]): { jobs: WriteJobsResource; get: jest.Mock } {
    const get = jest.fn(async () => job(states.shift() ?? 'succeeded'));
    return { jobs: new WriteJobsResource({ get } as unknown as FetchClient), get };
}

describe('WriteJobsResource.settle', () => {
    it('reads the job again until it has settled, and answers it as it then stands', async () => {
        const { jobs, get } = resourceReading(['running', 'failed']);
        const settled = await jobs.settle(job('queued'), { pollMs: 1 });
        expect(settled.state).toBe('failed');
        expect(get).toHaveBeenCalledTimes(2);
    });

    it('reads nothing for a job that has already settled', async () => {
        const { jobs, get } = resourceReading([]);
        expect((await jobs.settle(job('succeeded'))).state).toBe('succeeded');
        expect(get).not.toHaveBeenCalled();
    });

    it('throws when the job has not settled within the timeout', async () => {
        const { jobs } = resourceReading(['running', 'running', 'running', 'running', 'running', 'running', 'running', 'running']);
        await expect(jobs.settle(job('queued'), { pollMs: 5, timeoutMs: 12 })).rejects.toThrow(/had not settled/);
    });
});
