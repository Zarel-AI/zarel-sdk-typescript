// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// ── State Machine ────────────────────────────────────────────────────────
//
// EVERY RESPONSE TYPE HERE IS DERIVED from the runtime API's OpenAPI document (through
// `generated/runtime.ts`), so there is one description of the `/runtime/state-machine/*` wire:
//   /runtime/state-machine/instances            (readonly)
//   /runtime/state-machine/events               (readonly)
//
// An optional key with no value is ABSENT from the response, not `null`.

import type {
    StateMachineEventListPayload,
    StateMachineEventPayload,
    StateMachineInstanceListPayload,
    StateMachineInstancePayload,
} from '../generated';

/** One record-field state machine. Every property is always present and never `null`. */
export type StateMachineInstance = StateMachineInstancePayload;
export type StateMachineInstanceListResponse = StateMachineInstanceListPayload;
export type StateMachineInstanceResponse = StateMachineInstance;

export interface StateMachineEventListParams {
    entity_name?: string;
    instance_id?: string;
}

/** One recorded transition. */
export type StateMachineEvent = StateMachineEventPayload;
export type StateMachineEventListResponse = StateMachineEventListPayload;
export type StateMachineEventResponse = StateMachineEvent;
