// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { type FetchClient, localeQuery } from '../_internal/fetch-client';
import { confirmationHeaders } from '../_internal/confirmation';
import { ifMatch } from '../_internal/if-match';
import { ZarelError } from '../errors';
import { PagePromise, offsetWithTotal, type PageParams } from '../_internal/pagination';
import type { ConfirmationRetryOptions } from '../types/confirmation';
import type { BulkImportRequest } from '../types/imports';
import type {
    AvailabilityParams,
    AvailabilityResponse,
    RecordData,
    RecordListParams,
    RecordListResponse,
    RecordResponse,
    RecordRewriteOptions,
    VersionedRecord,
} from '../types/records';
import type { LocaleOptions } from '../types/locale';
import type { WriteJob } from './write-jobs';

/** Options for paginated list calls — locale plus an optional cancellation signal. */
type ListOptions = LocaleOptions & { signal?: AbortSignal };

/** What a rewrite sends: its consent, and the version it was computed from as a strong entity tag. */
function rewriteHeaders(options: RecordRewriteOptions | undefined): Record<string, string> | undefined {
    const headers = {
        ...confirmationHeaders(options?.confirmationToken),
        ...(options?.expectedVersion === undefined ? {} : ifMatch(options.expectedVersion)),
    };
    return Object.keys(headers).length > 0 ? headers : undefined;
}

export class RecordsResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * List and filter records for a given entity.
     *
     * Returns a {@link PagePromise}: `await` it for the first page
     * (`{ records, total }` — unchanged), or `for await (… of …)` to
     * auto-paginate over every record across all pages. Pass `{ signal }` to
     * cancel an in-flight page; `break` also stops further fetches.
     */
    list(
        entityName: string,
        params?: RecordListParams,
        options?: ListOptions,
    ): PagePromise<RecordListResponse, RecordData> {
        const buildQuery = (offset?: number, limit?: number): Record<string, string | number | boolean | undefined> => {
            const query: Record<string, string | number | boolean | undefined> = {};
            if (limit !== undefined) query.limit = limit;
            if (offset !== undefined) query.offset = offset;

            if (params?.filters) {
                for (const [key, value] of Object.entries(params.filters)) {
                    if (value === null || value === undefined) continue;
                    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
                        query[`filters[${key}]`] = value;
                    } else {
                        query[`filters[${key}]`] = JSON.stringify(value);
                    }
                }
            }

            if (params?.sort && params.sort.length > 0) {
                query.sort = JSON.stringify(params.sort);
            }

            if (options?.locale) query.locale = options.locale;
            return query;
        };

        const signal = options?.signal;
        const fetchPage = (p: PageParams): Promise<RecordListResponse> => {
            const query = buildQuery(p.offset, p.limit);
            return this.client.get<RecordListResponse>(`/runtime/records/${entityName}`, query, { operationId: 'listRuntimeRecords', ...(signal ? { signal } : {}) });
        };

        return new PagePromise(
            fetchPage,
            offsetWithTotal<RecordListResponse, RecordData>((page) => page.records, (page) => page.total),
            {
                ...(params?.limit !== undefined ? { limit: params.limit } : {}),
                ...(params?.offset !== undefined ? { offset: params.offset } : {}),
            },
        );
    }

    /**
     * The free times of an entity whose exclusion declares the hours its interval lies within: the
     * slots of `duration` milliseconds, one every `step`, that lie inside those hours and overlap no booking.
     * Derived, never stored; it answers intervals and no field of a booking, and asks the `availability`
     * grant, which `list` is not. An entity with no such hours has no read: a 404 `availability_not_declared`.
     */
    async availability(entityName: string, params: AvailabilityParams): Promise<AvailabilityResponse> {
        return await this.client.get<AvailabilityResponse>(
            `/runtime/records/${entityName}/availability`,
            {
                resource: params.resource,
                from: params.from,
                to: params.to,
                duration: params.duration,
                ...(params.step === undefined ? {} : { step: params.step }),
            },
            { operationId: 'getRuntimeRecordAvailability' },
        );
    }

    /**
     * Get a single record by ID.
     */
    async get(
        entityName: string,
        recordId: string | number,
        options?: LocaleOptions,
    ): Promise<RecordResponse> {
        return await this.client.get<RecordResponse>(
            `/runtime/records/${entityName}/${recordId}`,
            localeQuery(options),
            { operationId: 'getRuntimeRecord' },
        );
    }

    /**
     * Get a single record and the version it was read at, for
     * `{ expectedVersion }` on a later {@link update} or {@link delete}.
     */
    async getVersioned(
        entityName: string,
        recordId: string | number,
        options?: LocaleOptions,
    ): Promise<VersionedRecord> {
        let etag: string | null = null;
        const record = await this.client.get<RecordResponse>(
            `/runtime/records/${entityName}/${recordId}`,
            localeQuery(options),
            { operationId: 'getRuntimeRecord', onResponseHeaders: (headers) => { etag = headers.get('etag'); } },
        );
        const version = /^"(.+)"$/.exec(etag ?? '')?.[1];
        if (version === undefined) {
            // A proxy that compressed the answer weakens its tag, and no write can state a weak one.
            throw new ZarelError('the record was read without a strong ETag: its version cannot be stated', { reason: etag ?? 'no ETag' });
        }
        return { record, version };
    }

    /**
     * Create a new record for the specified entity.
     *
     * A `confirm` guard can pause this write: the thrown `ZarelAPIError` carries
     * `.confirmation`. Show every `guards[].prompt`, then call
     * again with the IDENTICAL `data` plus `{ confirmationToken }`.
     */
    async create(
        entityName: string,
        data: Record<string, unknown>,
        options?: ConfirmationRetryOptions,
    ): Promise<RecordResponse> {
        return await this.client.post<RecordResponse>(`/runtime/records/${entityName}`, data, {
            operationId: 'createRuntimeRecord',
            headers: confirmationHeaders(options?.confirmationToken),
        });
    }

    /**
     * Create multiple records for the specified entity. The import runs as a job, which this answers as it
     * stood when it was accepted: read it again with `client.runtime.jobs.get(job.id)` until its `state` is
     * `succeeded` or `failed`; its `result` says what each item came to, by `record_id` and `error_code`.
     *
     * Sent again under its `Idempotency-Key` after a `5xx`, a timeout or a lost connection, it creates no
     * second job and answers the first one as it now stands.
     */
    async bulk(entityName: string, request: BulkImportRequest): Promise<WriteJob> {
        return await this.client.post<WriteJob>(`/runtime/records/${entityName}/bulk`, request, { operationId: 'bulkImportRuntimeRecords' });
    }

    /**
     * Update an existing record. See {@link create} for the confirmation
     * round-trip `options.confirmationToken` completes.
     *
     * With `options.expectedVersion` the write commits only while the record is at
     * that version, as {@link getVersioned} read it: a version it moved past rejects
     * with a 412 `ZarelAPIError`, nothing is written, and `details.current` is the
     * record as it is now. It is how a client takes a transition only one writer may take.
     */
    async update(
        entityName: string,
        recordId: string | number,
        data: Partial<RecordData>,
        options?: RecordRewriteOptions,
    ): Promise<RecordResponse> {
        const headers = rewriteHeaders(options);
        return await this.client.patch<RecordResponse>(`/runtime/records/${entityName}/${recordId}`, data, {
            operationId: 'patchRuntimeRecord',
            ...(headers ? { headers } : {}),
        });
    }

    /**
     * Delete a record. See {@link create} for the confirmation round-trip
     * `options.confirmationToken` completes, and {@link update} for what
     * `options.expectedVersion` does.
     */
    async delete(
        entityName: string,
        recordId: string | number,
        options?: RecordRewriteOptions,
    ): Promise<void> {
        const headers = rewriteHeaders(options);
        await this.client.del(`/runtime/records/${entityName}/${recordId}`, {
            operationId: 'deleteRuntimeRecord',
            ...(headers ? { headers } : {}),
        });
    }
}
