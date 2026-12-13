// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { ZarelAPIError, ZarelAuthError, ZarelError, ZarelTimeoutError } from '../errors';
import type { LocaleOptions } from '../types/locale';
import type {
    EventStreamHandle,
    EventStreamHandlers,
    EventStreamOptions,
} from '../types/events-stream';
import type { McpJsonRpcRequest, McpJsonRpcResponse } from '../types/mcp';
import { resolveAuthHeaders, type RequireTokenCode } from './auth-headers';
import { apiErrorOf, errorBodyOf } from './error-body';
import { parseRetryAfter } from './retry-after';
import { USER_AGENT } from './version';
import { runOnError, runOnResponse, type Interceptors } from './interceptors';
import { runEventStream, type ConnectOutcome } from './sse-client';
import { extractMcpResponse } from './mcp';

// Produce a query-record fragment from LocaleOptions.
// When `locale` is undefined the result is `{}`, so the SDK omits
// `?locale=` entirely (the server applies its own resolution chain).
export function localeQuery(options?: LocaleOptions): Record<string, string> {
    if (!options?.locale) return {};
    return { locale: options.locale };
}

// Like `localeQuery`, but `undefined` instead of `{}` when no locale is set,
// for call sites that pass no query at all in that case.
export function localeQueryOrUndefined(options?: LocaleOptions): { locale: string } | undefined {
    if (!options?.locale) return undefined;
    return { locale: options.locale };
}

// ── Public types ────────────────────────────────────────────────────────

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * A token may be a static string or a provider (sync or async) resolved before
 * each request — the common auth-callback shape, which lets a caller refresh
 * an expiring token without rebuilding the client.
 */
export type TokenInput = string | (() => string | Promise<string>);

export interface FetchClientOptions {
    baseUrl: string;
    token: TokenInput;
    timeout?: number;
    maxRetries?: number;
    retryDelay?: number;
    /** Custom fetch implementation (defaults to global fetch). */
    fetch?: typeof globalThis.fetch;
    /**
     * When set, `request()` invokes `requireToken(token, requireTokenCode)`
     * before any network I/O. The runtime and contract FetchClients set
     * this to `'runtime_token_missing'` or `'contract_token_missing'`.
     */
    requireTokenCode?: RequireTokenCode;
    /**
     * Present when `token` is a credential the SDK renews itself — the token an API key was
     * exchanged for. A 401 on an operation that carries the credential then drops it, and the
     * request is sent ONCE more with a fresh one; a second 401 is the answer. Absent for a token the
     * caller gave (a string or its own provider): the SDK cannot renew that, so a 401 is final.
     */
    invalidateToken?: () => void;
    /**
     * Transport-managed (no-token) mode: a credential-injecting transport (e.g.
     * a backend proxy that holds the user's session) sets `Authorization` server-side, so this client
     * (a) SKIPS the `requireToken` presence guard and (b) OMITS the
     * `Authorization` header entirely. Opt-in only — direct consumers keep the
     * token-required guard.
     */
    transportManaged?: boolean;
    /**
     * Opt-in API version. When set, every request carries
     * `X-Zarel-Api-Version: <value>`. No backend reads it today (forward-looking);
     * unset ⇒ header omitted.
     */
    apiVersion?: string;
    /**
     * Opt-in per-attempt request/response/error interceptors. See
     * `./interceptors`. `onRequest` may mutate the outgoing headers (throw
     * aborts); `onResponse`/`onError` are read-only observers (throw swallowed).
     */
    interceptors?: Interceptors;
    /**
     * The codegen-derived envelope-unwrap map for THIS plane. Keyed by
     * `operationId`; `{unwrap:true}` ⇒ the transport validates the
     * `{success,data}` envelope and returns `data`, `{unwrap:false}` ⇒ the body
     * is returned whole. The SINGLE unwrap authority (no runtime heuristic, no
     * manual opt-outs). `{credential:false}` ⇒ the operation declares
     * `security: []`: the transport sends no `Authorization` header and requires
     * no token for it. Injected per plane by `client.ts`
     * (`RUNTIME_OPERATIONS` / `CONTRACT_OPERATIONS`).
     */
    operations: Readonly<Record<string, OperationTraits>>;
}

/** The identity of one request, shared by every attempt and by a send after a renewed credential. */
interface RequestIds {
    readonly requestId: string;
    readonly idempotencyKey: string;
}

/** What the generated map says of one operation (codegen from the OpenAPI document). */
export interface OperationTraits {
    readonly unwrap: boolean;
    readonly credential: boolean;
    /**
     * The operation declares the `Idempotency-Key` header: its server answers a replay of one key
     * with what the first attempt answered, so the request may be sent again after a retryable
     * failure. A write without it is sent ONCE, because a 5xx or a lost answer does not say whether
     * the write happened, and sending it again could run it twice. A read is retried either way.
     */
    readonly idempotent: boolean;
}

export interface RequestOptions {
    method: HttpMethod;
    path: string;
    body?: unknown;
    query?: Record<string, string | number | boolean | string[] | undefined>;
    headers?: Record<string, string>;
    /** Skip automatic Idempotency-Key generation for this request. */
    skipIdempotency?: boolean;
    signal?: AbortSignal;
    /**
     * The OpenAPI `operationId` this request invokes. The
     * transport looks it up in the per-plane unwrap map to decide whether to
     * strip the `{success,data}` envelope — the SINGLE unwrap authority. An
     * `operationId` absent from the map is a fail-fast `ZarelError` (never a
     * silent `undefined`); a build-time cross-check guard makes that never fire
     * in production.
     */
    operationId: string;
    /**
     * `'arrayBuffer'` returns a successful body as its raw bytes, whatever its
     * content type, with no envelope unwrap — for the `application/gzip` evidence
     * bundles. Auth, retry and the non-2xx error mapping are the same as JSON's.
     */
    responseType?: 'json' | 'arrayBuffer';
    /** Handed a successful response's headers, for the call that reads one (a version's `ETag`). */
    onResponseHeaders?: (headers: Headers) => void;
}

/**
 * Per-call options for the convenience methods. `operationId` is REQUIRED (the
 * unwrap decision is keyed by it); `signal` is the optional `AbortSignal`.
 */
export interface CallOptions {
    operationId: string;
    signal?: AbortSignal;
    /**
     * Extra request headers for this call. Merged into the per-attempt header
     * set and re-sent on every retry. Used by the writes a `confirm` guard can
     * pause to carry `X-Zarel-Confirmation-Token`.
     */
    headers?: Record<string, string>;
    /** See `RequestOptions.skipIdempotency`. */
    skipIdempotency?: boolean;
    /** See `RequestOptions.onResponseHeaders`. */
    onResponseHeaders?: (headers: Headers) => void;
}

// ── Internals ───────────────────────────────────────────────────────────

export const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 500;
const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);
/** The `409` code of a write whose key's first attempt is still running (`http-surface` §3). */
const IDEMPOTENT_WRITE_IN_PROGRESS = 'idempotent_write_in_progress';
// Ceiling for an honoured `Retry-After` so a huge/malicious value can't hang
// the client (it still retries, just bounded).
const MAX_RETRY_AFTER_MS = 60_000;
const API_VERSION_HEADER = 'X-Zarel-Api-Version';

function generateId(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
        return globalThis.crypto.randomUUID();
    }
    // Fallback for environments without crypto.randomUUID
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

/**
 * A write's `Idempotency-Key`: 32 random bytes as 64 lowercase hex characters, the one shape the
 * server parses a key with (`IdempotencyKeySchema`). A UUID is refused there.
 */
function generateIdempotencyKey(): string {
    const bytes = new Uint8Array(32);
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
        globalThis.crypto.getRandomValues(bytes);
    } else {
        // Fallback for environments without Web Crypto, as `generateId` has.
        for (let i = 0; i < bytes.length; i++) bytes[i] = (Math.random() * 256) | 0;
    }
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function buildUrl(base: string, path: string, query?: Record<string, string | number | boolean | string[] | undefined>): string {
    // Strip leading slash so new URL() resolves path relative to base,
    // preserving all path segments in base (e.g. /v1).
    const relativePath = path.replace(/^\//, '');
    const url = new URL(relativePath, base.endsWith('/') ? base : `${base}/`);
    if (query) {
        for (const [key, value] of Object.entries(query)) {
            if (value === undefined) continue;
            if (Array.isArray(value)) {
                // Repeated query parameters (`?roles=a&roles=b`).
                for (const item of value) {
                    if (item !== undefined && item !== null) url.searchParams.append(key, String(item));
                }
            } else {
                url.searchParams.set(key, String(value));
            }
        }
    }
    return url.toString();
}

/** The keys a non-2xx error body's own envelope occupies; every other is `details`. */
const ERROR_BODY_KEYS: ReadonlySet<string> = new Set(['error']);

/** The keys a `{success:false}` envelope occupies; every other is `details`. */
const SUCCESS_ENVELOPE_KEYS: ReadonlySet<string> = new Set(['success', 'data', 'message', 'error']);

async function parseErrorBody(res: Response): Promise<ZarelAPIError> {
    let raw: unknown;
    try {
        raw = await res.json();
    } catch {
        // Response body is not JSON
    }
    return apiErrorOf(res.status, errorBodyOf(raw), {
        message: `HTTP ${res.status}: ${res.statusText}`,
        requestId: res.headers.get('x-request-id') ?? undefined,
    }, ERROR_BODY_KEYS);
}

/**
 * The single envelope-unwrap authority. Invoked ONLY
 * when the per-plane unwrap map classifies the operation `{unwrap:true}`. A valid
 * `{success,data}` envelope is unwrapped to `data`; a `success:false` envelope on
 * a 2xx response surfaces as a typed `ZarelAPIError`; a body that is NOT a valid
 * envelope (no boolean `success`) when the spec said it should be one is a
 * MALFORMED response → `ZarelError` (never a silent `undefined`). The unwrap
 * *decision* lives in the codegen map, not here.
 */
function unwrapEnvelope<T>(body: unknown, status: number, requestId: string | undefined): T {
    if (typeof body !== 'object' || body === null || typeof (body as Record<string, unknown>).success !== 'boolean') {
        throw new ZarelError(
            'malformed response: the OpenAPI marks this operation as envelope-wrapped but the body is not a {success,data} envelope',
        );
    }
    const env = body as Record<string, unknown>;
    if (env.success === true) {
        return env.data as T;
    }
    // success:false envelope on a 2xx response — surface as an API error.
    throw apiErrorOf(status, env, { message: `HTTP ${status}: request failed`, requestId }, SUCCESS_ENVELOPE_KEYS);
}

/** The optional slice of `CallOptions` every convenience method forwards verbatim. */
function callExtras(options: CallOptions): Pick<RequestOptions, 'signal' | 'headers' | 'skipIdempotency' | 'onResponseHeaders'> {
    return {
        ...(options.signal ? { signal: options.signal } : {}),
        ...(options.headers ? { headers: options.headers } : {}),
        ...(options.skipIdempotency !== undefined ? { skipIdempotency: options.skipIdempotency } : {}),
        ...(options.onResponseHeaders ? { onResponseHeaders: options.onResponseHeaders } : {}),
    };
}

function createAbortError(): Error {
    const error = new Error('Request aborted');
    error.name = 'AbortError';
    return error;
}

function isAbortError(error: unknown): boolean {
    return error instanceof Error && error.name === 'AbortError';
}

/** Wait `ms`, or reject with the transport's `AbortError` once `signal` aborts. Also the wait between reads of a settling turn. */
export function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
        return Promise.reject(createAbortError());
    }

    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal?.removeEventListener('abort', onAbort);
            resolve();
        }, ms);

        const onAbort = (): void => {
            clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
            reject(createAbortError());
        };

        signal?.addEventListener('abort', onAbort, { once: true });
    });
}

// ── FetchClient ─────────────────────────────────────────────────────────

export class FetchClient {
    private readonly baseUrl: string;
    private readonly token: TokenInput;
    private readonly transportManaged: boolean;
    private readonly timeout: number;
    private readonly maxRetries: number;
    private readonly retryDelay: number;
    private readonly fetchFn: typeof globalThis.fetch;
    private readonly requireTokenCode: FetchClientOptions['requireTokenCode'];
    private readonly apiVersion?: string;
    private readonly interceptors?: Interceptors;
    private readonly operations: Readonly<Record<string, OperationTraits>>;
    private readonly invalidateToken: (() => void) | undefined;

    constructor(options: FetchClientOptions) {
        // Construction never throws on missing token. When
        // `requireTokenCode` is set (and not transport-managed), the per-request
        // guard throws ZarelAuthError with that code before any network I/O.
        this.baseUrl = options.baseUrl.replace(/\/+$/, '');
        this.token = options.token;
        this.transportManaged = options.transportManaged ?? false;
        this.timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
        this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
        this.retryDelay = options.retryDelay ?? DEFAULT_RETRY_DELAY_MS;
        this.fetchFn = options.fetch ?? globalThis.fetch.bind(globalThis);
        this.requireTokenCode = options.requireTokenCode;
        this.apiVersion = options.apiVersion;
        this.interceptors = options.interceptors;
        this.operations = options.operations;
        this.invalidateToken = options.invalidateToken;
    }

    async request<T>(options: RequestOptions): Promise<T> {
        // The codegen-derived per-plane map is the SINGLE authority for what an operation needs:
        // looked up before any network I/O, an unmapped operationId fails fast. An operation that
        // declares `security: []` is sent with no credential and needs none.
        const op = (Object.prototype.hasOwnProperty.call(this.operations, options.operationId) ? this.operations[options.operationId] : undefined);
        if (!op) {
            throw new ZarelError('unmapped operation: the generated unwrap map has no entry for this operationId', { reason: options.operationId });
        }
        // Generated once per request, so a request sent again after a renewed credential is still
        // the SAME request to the server: one X-Request-Id, one Idempotency-Key.
        const ids: RequestIds = {
            requestId: options.headers?.['X-Request-Id'] ?? generateId(),
            idempotencyKey: generateIdempotencyKey(),
        };
        // Auth via the single shared authority: transport-managed
        // omits Authorization + skips the presence guard; otherwise it resolves
        // the token (string or provider), runs the presence guard, and yields
        // the Bearer header — all before any network I/O. Resolved OUTSIDE the send, so a
        // credential that cannot be obtained (a refused API key) fails the request as it is.
        const authHeaders = (): Promise<Record<string, string>> => (op.credential
            ? resolveAuthHeaders(this.token, this.transportManaged, this.requireTokenCode)
            : Promise.resolve({}));
        const invalidate = op.credential && !this.transportManaged ? this.invalidateToken : undefined;
        const first = await authHeaders();
        if (invalidate === undefined) return await this.send<T>(options, op, ids, first);
        try {
            return await this.send<T>(options, op, ids, first);
        } catch (error) {
            // The plane refused a credential the SDK renews itself: drop it, and send once more
            // with a fresh one. Nothing past a 401 was executed, so sending again repeats nothing.
            if (!(error instanceof ZarelAuthError) || error.code !== 'unauthorized') throw error;
            invalidate();
            return await this.send<T>(options, op, ids, await authHeaders());
        }
    }

    private async send<T>(
        options: RequestOptions,
        op: OperationTraits,
        ids: RequestIds,
        authHeaders: Record<string, string>,
    ): Promise<T> {
        const url = buildUrl(this.baseUrl, options.path, options.query);
        // The X-Request-Id must NOT live in baseHeaders because it is set per-attempt below.
        const requestId = ids.requestId;
        const baseHeaders: Record<string, string> = {
            'User-Agent': USER_AGENT,
            ...(this.apiVersion !== undefined ? { [API_VERSION_HEADER]: this.apiVersion } : {}),
            ...authHeaders,
            ...options.headers,
        };
        delete baseHeaders['X-Request-Id'];

        if (options.body !== undefined) {
            baseHeaders['Content-Type'] = 'application/json';
        }

        // Auto-generate Idempotency-Key for POST/PUT/PATCH, and for a DELETE whose operation declares
        // it, unless skipped. Generated once and reused across retries — this is intentional so
        // the server can deduplicate replayed mutations.
        if (
            !options.skipIdempotency &&
            (['POST', 'PUT', 'PATCH'].includes(options.method) || (options.method === 'DELETE' && op.idempotent)) &&
            !baseHeaders['Idempotency-Key']
        ) {
            baseHeaders['Idempotency-Key'] = ids.idempotencyKey;
        }

        let lastError: Error | undefined;
        // A read repeats nothing; a write repeats nothing only where its server reads the key, and
        // only when it carries one: every attempt then carries the same.
        const replayable = options.method === 'GET'
            || (op.idempotent && baseHeaders['Idempotency-Key'] !== undefined);
        const maxRetries = replayable ? this.maxRetries : 0;

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            if (options.signal?.aborted) {
                throw createAbortError();
            }

            const headers: Record<string, string> = {
                ...baseHeaders,
                'X-Request-Id': requestId,
            };
            // Server-advertised retry delay for this attempt (set only when a
            // retryable response carries a parseable `Retry-After`; never on a
            // network/timeout error, which produces no response).
            let retryAfterMs: number | undefined;
            // True once this attempt received an HTTP response (any status),
            // so a POST-response throw (e.g. a malformed-JSON 2xx body) does NOT
            // also fire onError — onResponse already fired, and the two are
            // mutually exclusive per attempt.
            let responded = false;
            // onRequest runs OUTSIDE the try so its throw aborts the request
            // (propagates, no fetch, no retry) rather than being caught as a
            // retryable error. It mutates `headers` in place (last word over
            // auth/idempotency/identity, re-applied every attempt).
            if (this.interceptors?.onRequest) {
                await this.interceptors.onRequest({ method: options.method, url, headers, attempt });
            }
            try {
                const response = await this.fetchWithTimeout(url, {
                    method: options.method,
                    headers,
                    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
                }, options.signal);
                responded = true;

                // onResponse fires for EVERY HTTP response (any status),
                // before status branching. Read-only; swallowed throw.
                await runOnResponse(this.interceptors, { method: options.method, url, status: response.status, attempt });

                if (response.ok) {
                    options.onResponseHeaders?.(response.headers);
                    if (options.responseType === 'arrayBuffer') {
                        return await response.arrayBuffer() as T;
                    }
                    // 204 No Content — or any ok response with no body
                    if (response.status === 204) {
                        return undefined as T;
                    }
                    const contentType = response.headers.get('content-type');
                    const contentLength = response.headers.get('content-length');
                    if (contentLength === '0') {
                        return undefined as T;
                    }
                    if (contentType !== null && !contentType.includes('application/json')) {
                        return undefined as T;
                    }
                    const parsed: unknown = await response.json();
                    return op.unwrap ? unwrapEnvelope<T>(parsed, response.status, requestId) : (parsed as T);
                }

                // 401 → immediate auth error, no retry
                if (response.status === 401) {
                    const apiError = await parseErrorBody(response);
                    throw new ZarelAuthError('unauthorized', apiError.reason);
                }

                // Non-retryable error → throw immediately. A write sent again under its key while the
                // attempt that first carried it is still running is answered `409
                // idempotent_write_in_progress`: the same key answers it once that ends, so it is
                // retried like a transient failure, and only then.
                const refusal = await parseErrorBody(response);
                const inProgress = response.status === 409 && refusal.code === IDEMPOTENT_WRITE_IN_PROGRESS
                    && options.method !== 'GET' && replayable;
                if (!RETRYABLE_STATUS_CODES.has(response.status) && !inProgress) {
                    throw refusal;
                }

                // Retryable error → store and continue loop
                lastError = refusal;
                // Honour the server's `Retry-After` for this attempt's wait.
                retryAfterMs = parseRetryAfter(response.headers.get('Retry-After'), Date.now());
            } catch (error) {
                if (isAbortError(error) || options.signal?.aborted) {
                    throw createAbortError();
                }
                // Deterministic SDK errors propagate immediately (no retry):
                // ZarelAuthError, non-retryable ZarelAPIError (incl. the success:false
                // envelope), and a malformed-envelope ZarelError. Only ZarelTimeoutError
                // and network errors fall through to the retry path.
                if (error instanceof ZarelError && !(error instanceof ZarelTimeoutError)) {
                    throw error;
                }
                // Retryable: ZarelAPIError (retryable status), ZarelTimeoutError, network errors
                // onError fires ONLY for a no-response transport failure
                // (network error / timeout). HTTP error statuses already fired
                // onResponse above; aborts/deterministic errors re-threw before
                // reaching this point; and a POST-response throw (`responded`
                // already true — e.g. a malformed-JSON 2xx) must NOT fire onError
                // (onResponse covered it). Read-only; swallowed throw.
                if (!responded) {
                    await runOnError(this.interceptors, { method: options.method, url, error, attempt });
                }
                lastError = error instanceof Error ? error : new Error(String(error));
            }

            // Wait before retry. An honoured `Retry-After` (clamped to the
            // ceiling) takes precedence over the exponential backoff with jitter.
            if (attempt < maxRetries) {
                let delay: number;
                if (retryAfterMs !== undefined) {
                    delay = Math.min(retryAfterMs, MAX_RETRY_AFTER_MS);
                } else {
                    const backoff = this.retryDelay * Math.pow(2, attempt);
                    const jitter = Math.random() * backoff * 0.1;
                    delay = backoff + jitter;
                }
                await sleepWithSignal(delay, options.signal);
            }
        }

        throw lastError ?? new Error('Request failed after retries');
    }

    // Convenience methods. Every call MUST declare its `operationId` (the
    // per-plane unwrap map is the single unwrap authority).
    async get<T>(
        path: string,
        query: Record<string, string | number | boolean | string[] | undefined> | undefined,
        options: CallOptions,
    ): Promise<T> {
        return await this.request<T>({ method: 'GET', path, operationId: options.operationId, ...(query ? { query } : {}), ...callExtras(options) });
    }

    /** `get`, reading the successful body as raw bytes (see `RequestOptions.responseType`). */
    async getBinary(
        path: string,
        query: Record<string, string | number | boolean | string[] | undefined> | undefined,
        options: CallOptions,
    ): Promise<ArrayBuffer> {
        return await this.request<ArrayBuffer>({ method: 'GET', path, operationId: options.operationId, responseType: 'arrayBuffer', ...(query ? { query } : {}), ...callExtras(options) });
    }

    async post<T>(path: string, body: unknown, options: CallOptions): Promise<T> {
        return await this.request<T>({ method: 'POST', path, body, operationId: options.operationId, ...callExtras(options) });
    }

    async patch<T>(path: string, body: unknown, options: CallOptions): Promise<T> {
        return await this.request<T>({ method: 'PATCH', path, body, operationId: options.operationId, ...callExtras(options) });
    }

    async put<T>(path: string, body: unknown, options: CallOptions): Promise<T> {
        return await this.request<T>({ method: 'PUT', path, body, operationId: options.operationId, ...callExtras(options) });
    }

    /** A DELETE carries no body, so what narrows it rides the query, as `get`'s does. */
    async del<T>(
        path: string,
        options: CallOptions,
        query?: Record<string, string | number | boolean | string[] | undefined>,
    ): Promise<T> {
        return await this.request<T>({ method: 'DELETE', path, operationId: options.operationId, ...(query ? { query } : {}), ...callExtras(options) });
    }

    /**
     * Open a typed Server-Sent-Events stream against `path` (a runtime-plane
     * SSE endpoint). Reuses this client's own `fetch`, baseUrl, and the SHARED auth
     * authority (`resolveAuthHeaders`) — no separate token logic. The
     * reconnect loop + frame parsing live in `sse-client.ts`; this method only
     * provides the `connect` closure (fetch + status classification). Returns a
     * teardown handle synchronously.
     */
    openEventStream(
        path: string,
        handlers: EventStreamHandlers,
        options: EventStreamOptions = {},
    ): EventStreamHandle {
        const url = buildUrl(this.baseUrl, path);
        const connect = async (
            lastEventId: string | undefined,
            signal: AbortSignal,
        ): Promise<ConnectOutcome> => {
            // Same auth authority as the REST path; a missing direct token throws
            // ZarelAuthError here, which the loop surfaces as a terminal onError.
            const authHeaders = await resolveAuthHeaders(this.token, this.transportManaged, this.requireTokenCode);
            const headers: Record<string, string> = {
                ...authHeaders,
                'Accept': 'text/event-stream',
            };
            if (lastEventId !== undefined) {
                headers['Last-Event-ID'] = lastEventId;
            }
            let response: Response;
            try {
                response = await this.fetchFn(url, {
                    method: 'GET',
                    headers,
                    signal,
                    // Transport-managed (proxy/cookie): send credentials so the
                    // session cookie reaches the credential-injecting transport.
                    ...(this.transportManaged ? { credentials: 'include' } : {}),
                });
            } catch (error) {
                // Abort = teardown (the loop already knows it's closed); otherwise a
                // network error is transient → reconnect.
                if (signal.aborted) return { kind: 'transient' };
                return { kind: 'transient', error };
            }
            if (response.ok) {
                if (!response.body) return { kind: 'transient' };
                return { kind: 'open', body: response.body };
            }
            if (response.status === 401) {
                // A credential the SDK renews is dropped, so the next stream opened carries a
                // fresh one; this one ends, as every 401 on a stream does.
                this.invalidateToken?.();
                const apiError = await parseErrorBody(response);
                return { kind: 'terminal', error: new ZarelAuthError('unauthorized', apiError.reason) };
            }
            // 408/429/5xx are retryable (transient); 403 + other 4xx are terminal.
            if (RETRYABLE_STATUS_CODES.has(response.status)) {
                return { kind: 'transient' };
            }
            return { kind: 'terminal', error: await parseErrorBody(response) };
        };
        return runEventStream({ connect, handlers, options });
    }

    /**
     * POST one MCP JSON-RPC message to a stateless MCP transport path
     * (POST /runtime/mcp) and return the typed JSON-RPC response. Reuses the
     * SHARED auth authority (`resolveAuthHeaders`) and the pure SSE
     * de-framer (`extractMcpResponse`), accepting either an `application/json`
     * body or a single `text/event-stream` frame. Unlike `request()` this does
     * NOT run the `{success,data}` envelope unwrap (MCP is bare JSON-RPC) and
     * makes a SINGLE attempt — no retry, no Idempotency-Key — because a
     * `tools/call` may be a non-idempotent mutation that must never be silently
     * re-issued. A protocol-level JSON-RPC error is returned in the union (not
     * thrown); transport failures throw exactly as the REST path (401 →
     * ZarelAuthError, other non-ok → ZarelAPIError).
     */
    async postMcp(
        path: string,
        message: McpJsonRpcRequest,
        requestOptions?: { signal?: AbortSignal },
    ): Promise<McpJsonRpcResponse> {
        const authHeaders = await resolveAuthHeaders(this.token, this.transportManaged, this.requireTokenCode);
        const url = buildUrl(this.baseUrl, path);
        const headers: Record<string, string> = {
            'User-Agent': USER_AGENT,
            ...(this.apiVersion !== undefined ? { [API_VERSION_HEADER]: this.apiVersion } : {}),
            ...authHeaders,
            'Content-Type': 'application/json',
            'Accept': 'application/json, text/event-stream',
        };
        const response = await this.fetchWithTimeout(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(message),
            // Transport-managed (proxy/cookie): send credentials so the session
            // cookie reaches the credential-injecting transport.
            ...(this.transportManaged ? { credentials: 'include' } : {}),
        }, requestOptions?.signal);

        if (!response.ok) {
            if (response.status === 401) {
                const apiError = await parseErrorBody(response);
                throw new ZarelAuthError('unauthorized', apiError.reason);
            }
            throw await parseErrorBody(response);
        }
        const bodyText = await response.text();
        return extractMcpResponse(response.headers.get('content-type'), bodyText);
    }

    private async fetchWithTimeout(url: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
        if (signal?.aborted) {
            throw createAbortError();
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeout);
        const onAbort = (): void => {
            controller.abort();
        };

        signal?.addEventListener('abort', onAbort, { once: true });
        try {
            return await this.fetchFn(url, { ...init, signal: controller.signal });
        } catch (error) {
            if (isAbortError(error)) {
                if (signal?.aborted) {
                    throw createAbortError();
                }
                throw new ZarelTimeoutError(this.timeout);
            }
            throw error;
        } finally {
            signal?.removeEventListener('abort', onAbort);
            clearTimeout(timer);
        }
    }
}
