// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.admin.eventsRules CRUD.
// Maps to the contract API's `/contract/events/rules` routes (the unified event-condition-action model).

import type { FetchClient } from '../_internal/fetch-client';
import type { EventRulePatch, EventRuleRecord, EventRuleWrite } from '../types/mcp-and-events-contract';
import type { ContractDeletedAck } from '../types/flows-contract';

export type { EventRulePatch, EventRuleRecord, EventRuleWrite };

export class EventsRulesResource {
    constructor(private readonly client: FetchClient) {}

    async list(): Promise<EventRuleRecord[]> {
        return await this.client.get('/contract/events/rules', undefined, { operationId: 'listEventRules' });
    }

    async get(name: string): Promise<EventRuleRecord> {
        return await this.client.get(`/contract/events/rules/${encodeURIComponent(name)}`, undefined, { operationId: 'getEventRule' });
    }

    async create(input: EventRuleWrite): Promise<EventRuleRecord> {
        return await this.client.post('/contract/events/rules', input, { operationId: 'createEventRule' });
    }

    async put(name: string, input: EventRuleWrite): Promise<EventRuleRecord> {
        return await this.client.put(`/contract/events/rules/${encodeURIComponent(name)}`, input, { operationId: 'replaceEventRule' });
    }

    async patch(name: string, patch: EventRulePatch): Promise<EventRuleRecord> {
        return await this.client.patch(`/contract/events/rules/${encodeURIComponent(name)}`, patch, { operationId: 'patchEventRule' });
    }

    async delete(name: string): Promise<ContractDeletedAck> {
        return await this.client.del<ContractDeletedAck>(`/contract/events/rules/${encodeURIComponent(name)}`, { operationId: 'deleteEventRule' });
    }
}

/**
 * `contract.events.*` — the top-level `events` section. Today it exposes the
 * `rules` collection; the wrapper mirrors the HTTP nesting `/contract/events/rules`.
 */
export class ContractEventsResource {
    readonly rules: EventsRulesResource;
    constructor(client: FetchClient) {
        this.rules = new EventsRulesResource(client);
    }
}
