// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Wire-level types for the actions dispatch surface.
 *
 * Lives under `types/` so consumers can reach them via the
 * `@zarel-ai/sdk/types` subpath.
 */
import type { ConfirmationRetryOptions } from './confirmation';

export interface ActionDispatchParams {
    /** Optional record id for record-scoped actions. null/undefined for entity-level. */
    record_id?: string | number | null;
    /** Optional payload forwarded to the underlying entity intent. */
    payload?: Record<string, unknown>;
}

/** How a dispatch is sent: the confirmation retry, and the key a write is carried out once under. */
export interface ActionDispatchOptions extends ConfirmationRetryOptions {
    /**
     * The `Idempotency-Key`, 64 lowercase hex characters. A write dispatched again under one key by
     * one actor, on one action and record, is carried out once: the second answers
     * `deduplicated: true` and the record as it now stands. The client mints one per call when it
     * is not given and sends every retry of that call under it, so pass one only to send the same
     * write again from another call (a CLI invocation repeated, a job retried).
     */
    idempotencyKey?: string;
}

export interface ActionDispatchSuccessResponse {
    success: true;
    /** The dispatched record (for create/update verbs). null for delete. */
    data: Record<string, unknown> | null;
    /** Telemetry tag: the name of the action that was dispatched. */
    resolved_via_action: string;
    /** Present when this dispatch's `Idempotency-Key` had already been carried out: nothing was written. */
    deduplicated?: true;
}
