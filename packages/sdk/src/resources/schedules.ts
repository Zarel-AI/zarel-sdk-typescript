// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { ScheduleActivityPayload } from '../generated';

/** What the clock has done for each declared schedule, `/runtime/schedules`. */
export class SchedulesResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Each schedule with its zone, its reacting rules, its latest firings (newest first) and its next
     * slots. Needs `read` on `schedules/firings`; without it the route answers 404.
     */
    async listScheduleActivity(): Promise<{ readonly schedules: readonly ScheduleActivityPayload[] }> {
        return await this.client.get('/runtime/schedules', undefined, { operationId: 'listScheduleActivity' });
    }
}
