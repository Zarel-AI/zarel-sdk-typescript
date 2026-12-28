// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { describe, it, expect, jest } from '@jest/globals';
import type { FetchClient } from '../src/_internal/fetch-client';
import { SchedulesResource as ContractSchedules } from '../src/contract/roots/schedules';
import { SchedulesResource as RuntimeSchedules } from '../src/resources/schedules';

describe('the schedules, on both planes', () => {
    it('reads the declared schedules from the contract plane', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ schedules: [] }));
        expect(await new ContractSchedules({ get } as unknown as FetchClient).list()).toEqual({ schedules: [] });
        expect(get).toHaveBeenCalledWith('/contract/schedules', undefined, { operationId: 'listSchedules' });
    });

    it('reads what the clock has done from the runtime plane', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ schedules: [] }));
        expect(await new RuntimeSchedules({ get } as unknown as FetchClient).listScheduleActivity()).toEqual({ schedules: [] });
        expect(get).toHaveBeenCalledWith('/runtime/schedules', undefined, { operationId: 'listScheduleActivity' });
    });
});
