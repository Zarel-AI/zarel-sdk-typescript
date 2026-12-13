// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { ConfirmationRetryOptions } from './confirmation';

// ── Records ──────────────────────────────────────────────────────────────

/**
 * A resolved reference label as delivered in the `ref_labels` sidecar.
 * A `string` for a single `reference`; a positional array (aligned to the id
 * array, `null` where the target record was not visible) for a `reference[]`. This
 * single-shape union is the wire contract — consumers should read it through the
 * `@zarel-ai/react` `singleRefLabel` / `refLabelAt` accessors rather than
 * hand-narrowing `typeof` / `Array.isArray`.
 */
export type RefLabel = string | Array<string | null>;

export interface RecordData {
    id?: number;
    owner_name?: string;
    created_at?: string;
    updated_at?: string;
    /**
     * Resolved reference labels, keyed by reference field name. Absent
     * when the field has no resolvable label — consumers fall back to `<entity>#<id>`.
     */
    ref_labels?: Record<string, RefLabel>;
    [key: string]: unknown;
}

export type FilterOp =
    | 'eq' | 'neq'
    | 'contains' | 'startsWith' | 'endsWith'
    | 'gt' | 'gte' | 'lt' | 'lte'
    | 'between'
    | 'in' | 'not_in'
    | 'before' | 'after'
    | 'is_empty' | 'is_not_empty';

export interface FilterExpr {
    op: FilterOp;
    value?: unknown;
}

export type FilterValue = string | number | boolean | FilterExpr | FilterExpr[];

export type SortDir = 'asc' | 'desc';

export interface SortSpec {
    field: string;
    dir: SortDir;
}

export interface RecordListParams {
    limit?: number;
    offset?: number;
    filters?: Record<string, FilterValue>;
    sort?: SortSpec[];
}

// The transport unwraps the {success,data} envelope, so these
// response types are the UNWRAPPED `data` payloads (no envelope wrapper).
export interface RecordListResponse {
    records: RecordData[];
    total: number;
}

export type RecordResponse = RecordData;

/**
 * What `records.availability` asks. `duration` and `step` are milliseconds, as a `duration` field
 * holds them; `step` defaults to `duration`. `from` and `to` are datetimes (a zoneless one is read in the
 * tenant's timezone), `to` at most 31 days after `from`.
 */
export interface AvailabilityParams {
    /** The id of the record the entity's exclusion is `over` — the professional, the room. */
    resource: string | number;
    from: string;
    to: string;
    duration: number;
    step?: number;
}

/** One free slot: its start and its end (exclusive), as stored datetimes in the tenant's zone. */
export interface AvailabilitySlot {
    from: string;
    to: string;
}

/** The free times of one resource in a window (`records.availability`). */
export interface AvailabilityResponse {
    free: AvailabilitySlot[];
}

/** A record and the version it was read at (`records.getVersioned`). The version is opaque, compared for equality only. */
export interface VersionedRecord {
    readonly record: RecordResponse;
    readonly version: string;
}

/** Per-call options of a write over a record that exists. */
export interface RecordRewriteOptions extends ConfirmationRetryOptions {
    /** The version this write was computed from, sent as `If-Match`: the write commits only while the record is at it. */
    expectedVersion?: string;
}

export type { BulkImportRequest } from './imports';
