// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.schedules — the schedules the contract declares, `GET /contract/schedules`.

import type { FetchClient } from '../../_internal/fetch-client';
import type { ContractSchedulesPayload } from '../../generated';

export class SchedulesResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Every declared schedule with its cron, the zone it is read in and the rules that react to it. The
     * declaration alone: when each fired and fires next is `client.runtime.schedules.list()`.
     */
    async list(): Promise<ContractSchedulesPayload> {
        return await this.client.get('/contract/schedules', undefined, { operationId: 'listSchedules' });
    }
}
