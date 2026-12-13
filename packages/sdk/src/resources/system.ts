// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { HealthResponse } from '../types/system';

export class SystemResource {
    constructor(private readonly client: FetchClient) {}

    async health(): Promise<HealthResponse> {
        return await this.client.get<HealthResponse>('/health', undefined, { operationId: 'getHealth' });
    }
}
