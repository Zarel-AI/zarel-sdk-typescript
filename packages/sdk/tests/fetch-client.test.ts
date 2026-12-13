// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { FetchClient } from '../src/_internal/fetch-client';
import { ZarelAPIError, ZarelAuthError } from '../src/errors';

// ── Helpers ─────────────────────────────────────────────────────────────

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

function mockFetch(
    status: number,
    body: unknown,
    headers?: Record<string, string>,
): MockFetch {
    return jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>().mockResolvedValue({
        ok: status >= 200 && status < 300,
        status,
        statusText: `Status ${status}`,
        json: () => Promise.resolve(body),
        headers: new Headers(headers ?? {}),
    } as Response);
}

const OPS = { testOp: { unwrap: true, credential: true, idempotent: false } } as const;

function createClient(fetchFn: typeof globalThis.fetch, overrides?: Record<string, unknown>): FetchClient {
    return new FetchClient({
        baseUrl: 'https://api.test.com/v1',
        token: 'test-token',
        maxRetries: 0,
        fetch: fetchFn,
        operations: OPS,
        ...overrides,
    });
}

// ── Tests ───────────────────────────────────────────────────────────────

describe('FetchClient', () => {
    it('sends Authorization header', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.get('/test', undefined, { operationId: 'testOp' });

        const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
        const headers = init.headers as Record<string, string>;
        expect(headers['Authorization']).toBe('Bearer test-token');
    });

    // Wire-parity check. A default GET's header set is exactly
    // { Authorization, X-Request-Id } PLUS the single built-in
    // `User-Agent`. No `X-Zarel-Api-Version` (opt-in) and no other additions leak
    // in. This is the backward-compatibility invariant for the default client.
    it('adds only User-Agent to the default header set (parity)', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.get('/test', undefined, { operationId: 'testOp' });

        const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
        const headers = init.headers as Record<string, string>;
        expect(new Set(Object.keys(headers))).toEqual(
            new Set(['Authorization', 'X-Request-Id', 'User-Agent']),
        );
    });

    it('sends X-Request-Id header', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.get('/test', undefined, { operationId: 'testOp' });

        const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
        const headers = init.headers as Record<string, string>;
        const requestId = headers['X-Request-Id'];
        expect(requestId).toBeDefined();
        expect(typeof requestId).toBe('string');
    });

    it('preserves caller-provided X-Request-Id', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.request({
            method: 'GET',
            path: '/test',
            operationId: 'testOp',
            headers: { 'X-Request-Id': 'trace-123' },
        });

        const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
        const headers = init.headers as Record<string, string>;
        expect(headers['X-Request-Id']).toBe('trace-123');
    });

    it('reuses the same X-Request-Id on each retry attempt for one logical request', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>()
            .mockResolvedValueOnce({
                ok: false,
                status: 500,
                statusText: 'Internal Server Error',
                json: () => Promise.resolve({
                    error: { type: 'server', code: 'INTERNAL_ERROR', message: 'Oops' },
                }),
                headers: new Headers(),
            } as Response)
            .mockResolvedValueOnce({
                ok: true,
                status: 200,
                json: () => Promise.resolve({ success: true }),
                headers: new Headers(),
            } as Response);

        const client = new FetchClient({
            baseUrl: 'https://api.test.com/v1',
            token: 'test-token',
            maxRetries: 1,
            retryDelay: 10,
            fetch: fetchFn,
            operations: OPS,
        });

        await client.get('/test', undefined, { operationId: 'testOp' });

        const firstCall = fetchFn.mock.calls[0];
        const secondCall = fetchFn.mock.calls[1];

        expect(firstCall).toBeDefined();
        expect(secondCall).toBeDefined();

        const id1 = (firstCall as [string | URL | Request, RequestInit])[1].headers as Record<string, string>;
        const id2 = (secondCall as [string | URL | Request, RequestInit])[1].headers as Record<string, string>;
        expect(id1['X-Request-Id']).toBeDefined();
        expect(id2['X-Request-Id']).toBeDefined();
        expect(id1['X-Request-Id']).toBe(id2['X-Request-Id']);
    });

    it('sends Idempotency-Key on POST, in the one shape the server parses a key with', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.post('/test', { data: 1 }, { operationId: 'testOp' });
        await client.post('/test', { data: 1 }, { operationId: 'testOp' });

        const keys = fetchFn.mock.calls.map(([, init]) => (init as RequestInit & { headers: Record<string, string> }).headers['Idempotency-Key']);
        // `IdempotencyKeySchema`'s pattern: a UUID is refused `400 idempotency_key_invalid`.
        for (const key of keys) expect(key).toMatch(/^[0-9a-f]{64}$/);
        expect(keys[0]).not.toBe(keys[1]);
    });

    it('does NOT send Idempotency-Key on GET', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.get('/test', undefined, { operationId: 'testOp' });

        const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
        const headers = init.headers as Record<string, string>;
        expect(headers['Idempotency-Key']).toBeUndefined();
    });

    it('builds URL with query parameters', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.get('/test', { limit: 10, offset: 0 }, { operationId: 'testOp' });

        const [url] = fetchFn.mock.calls[0] as [string];
        expect(url).toContain('limit=10');
        expect(url).toContain('offset=0');
    });

    it('preserves base path segments (e.g. /v1) in constructed URL', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.get('/runtime/tools', undefined, { operationId: 'testOp' });

        const [url] = fetchFn.mock.calls[0] as [string];
        expect(url).toBe('https://api.test.com/v1/runtime/tools');
    });

    it('skips undefined query parameters', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.get('/test', { limit: 10, offset: undefined }, { operationId: 'testOp' });

        const [url] = fetchFn.mock.calls[0] as [string];
        expect(url).toContain('limit=10');
        expect(url).not.toContain('offset');
    });

    it('returns the unwrapped data payload on success', async () => {
        const payload = { success: true, data: [1, 2, 3] };
        const fetchFn = mockFetch(200, payload);
        const client = createClient(fetchFn);

        const result = await client.get('/test', undefined, { operationId: 'testOp' });
        expect(result).toEqual([1, 2, 3]);
    });

    it('sends JSON body on POST', async () => {
        const fetchFn = mockFetch(200, { success: true, data: { ok: true } });
        const client = createClient(fetchFn);

        await client.post('/test', { message: 'hello' }, { operationId: 'testOp' });

        const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
        const headers = init.headers as Record<string, string>;
        expect(headers['Content-Type']).toBe('application/json');
        expect(init.body).toBe(JSON.stringify({ message: 'hello' }));
    });

    describe('error handling', () => {
        it('throws ZarelAuthError on 401', async () => {
            const fetchFn = mockFetch(401, {
                error: { type: 'auth', code: 'UNAUTHORIZED', message: 'Bad token' },
            });
            const client = createClient(fetchFn);

            await expect(client.get('/test', undefined, { operationId: 'testOp' })).rejects.toThrow(ZarelAuthError);
        });

        it('throws ZarelAPIError on 400', async () => {
            const fetchFn = mockFetch(400, {
                error: {
                    type: 'validation',
                    code: 'BAD_REQUEST',
                    message: 'Missing field',
                    request_id: 'req-123',
                },
            });
            const client = createClient(fetchFn);

            try {
                await client.post('/test', {}, { operationId: 'testOp' });
                fail('Expected ZarelAPIError');
            } catch (err) {
                expect(err).toBeInstanceOf(ZarelAPIError);
                const apiErr = err as ZarelAPIError;
                expect(apiErr.status).toBe(400);
                expect(apiErr.type).toBe('validation');
                expect(apiErr.code).toBe('BAD_REQUEST');
                expect(apiErr.requestId).toBe('req-123');
            }
        });

        it('throws ZarelAPIError on 404', async () => {
            const fetchFn = mockFetch(404, {
                error: { type: 'not_found', code: 'NOT_FOUND', message: 'Gone' },
            });
            const client = createClient(fetchFn);

            await expect(client.get('/test', undefined, { operationId: 'testOp' })).rejects.toThrow(ZarelAPIError);
        });

        it('throws ZarelAPIError on 501 (planned endpoint)', async () => {
            const fetchFn = mockFetch(501, {
                error: {
                    type: 'not_implemented',
                    code: 'ENDPOINT_PLANNED',
                    message: 'This endpoint is planned but not yet implemented.',
                },
            });
            const client = createClient(fetchFn);

            try {
                await client.get('/records/tickets', undefined, { operationId: 'testOp' });
                fail('Expected ZarelAPIError');
            } catch (err) {
                expect(err).toBeInstanceOf(ZarelAPIError);
                const apiErr = err as ZarelAPIError;
                expect(apiErr.status).toBe(501);
                expect(apiErr.code).toBe('ENDPOINT_PLANNED');
            }
        });

        it('handles non-JSON error responses', async () => {
            const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>().mockResolvedValue({
                ok: false,
                status: 502,
                statusText: 'Bad Gateway',
                json: () => Promise.reject(new Error('Not JSON')),
                headers: new Headers(),
            } as Response);
            const client = createClient(fetchFn);

            try {
                await client.get('/test', undefined, { operationId: 'testOp' });
                fail('Expected ZarelAPIError');
            } catch (err) {
                expect(err).toBeInstanceOf(ZarelAPIError);
                const apiErr = err as ZarelAPIError;
                expect(apiErr.status).toBe(502);
                expect(apiErr.reason).toContain('502');
            }
        });

        // Wire-format extension: the optional `field` on an API error.
        it('constructs ZarelAPIError with explicit field parameter', () => {
            const err = new ZarelAPIError(400, 'invalid_request', 'validation_error', 'msg', 'req_x', 'fieldX');
            expect(err.field).toBe('fieldX');
        });

        it('omits field when constructed without it (backward-compat)', () => {
            const err = new ZarelAPIError(400, 'invalid_request', 'validation_error', 'msg', 'req_x');
            expect(err.field).toBeUndefined();
        });

        it('surfaces body.error.field through the fetch-client into ZarelAPIError', async () => {
            const fetchFn = mockFetch(400, {
                error: {
                    type: 'invalid_request',
                    code: 'validation_error',
                    message: 'Title is too short',
                    request_id: 'req-x',
                    field: 'title',
                },
            });
            const client = createClient(fetchFn);

            try {
                await client.post('/runtime/records/tasks', {}, { operationId: 'testOp' });
                fail('Expected ZarelAPIError');
            } catch (err) {
                expect(err).toBeInstanceOf(ZarelAPIError);
                const apiErr = err as ZarelAPIError;
                expect(apiErr.status).toBe(400);
                expect(apiErr.code).toBe('validation_error');
                expect(apiErr.field).toBe('title');
            }
        });

        it('leaves field undefined when envelope does not carry it', async () => {
            const fetchFn = mockFetch(403, {
                error: {
                    type: 'authorization_error',
                    code: 'insufficient_permissions',
                    message: 'Not allowed',
                    request_id: 'req-y',
                },
            });
            const client = createClient(fetchFn);

            try {
                await client.get('/runtime/records/tasks', undefined, { operationId: 'testOp' });
                fail('Expected ZarelAPIError');
            } catch (err) {
                expect(err).toBeInstanceOf(ZarelAPIError);
                expect((err as ZarelAPIError).field).toBeUndefined();
            }
        });

        // `details` is read off the body the `error` envelope came from. `error` sits
        // BETWEEN the two other keys, so neither "stop at `error`" nor "keep `error`" answers the
        // same object, and each key must carry its own value, not a neighbour's.
        it('carries every top-level key except `error` as details, each with its own value', async () => {
            const fetchFn = mockFetch(409, {
                reseeded_changeset_id: 'cs-9',
                error: { type: 'conflict', code: 'contract_hash_mismatch', message: 'stale' },
                base: 'v8',
            });
            const client = createClient(fetchFn);

            const err: unknown = await client.post('/test', {}, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect(err).toBeInstanceOf(ZarelAPIError);
            expect((err as ZarelAPIError).code).toBe('contract_hash_mismatch');
            expect((err as ZarelAPIError).details).toEqual({ reseeded_changeset_id: 'cs-9', base: 'v8' });
        });

        it('leaves details undefined when the body carries only `error`', async () => {
            const fetchFn = mockFetch(409, {
                error: { type: 'conflict', code: 'contract_hash_mismatch', message: 'stale' },
            });
            const client = createClient(fetchFn);

            const err: unknown = await client.post('/test', {}, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect(err).toBeInstanceOf(ZarelAPIError);
            expect((err as ZarelAPIError).code).toBe('contract_hash_mismatch');
            expect((err as ZarelAPIError).details).toBeUndefined();
        });

        // `error` comes in three published shapes, and none of them may hand
        // `ZarelAPIError` an `undefined` where its type promises a string.
        it('reads a string `error` as its OAuth code, and `error_description` as the reason', async () => {
            const fetchFn = mockFetch(403, { error: 'insufficient_scope', error_description: 'needs records:write' }, { 'x-request-id': 'req-s' });
            const client = createClient(fetchFn);

            const err: unknown = await client.get('/test', undefined, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect(err).toBeInstanceOf(ZarelAPIError);
            const apiErr = err as ZarelAPIError;
            expect(apiErr.type).toBe('unknown');
            expect(apiErr.code).toBe('insufficient_scope');
            expect(apiErr.reason).toBe('needs records:write');
            expect(apiErr.requestId).toBe('req-s');
            expect(apiErr.details).toEqual({ error_description: 'needs records:write' });
        });

        it('falls back to unknown / HTTP <status> around a string `error` with no description', async () => {
            const fetchFn = mockFetch(403, { error: 'unauthorized' });
            const client = createClient(fetchFn);

            const err: unknown = await client.get('/test', undefined, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect(err).toBeInstanceOf(ZarelAPIError);
            const apiErr = err as ZarelAPIError;
            expect(apiErr.type).toBe('unknown');
            expect(apiErr.code).toBe('unauthorized');
            expect(apiErr.reason).toBe('HTTP 403: Status 403');
            expect(apiErr.details).toBeUndefined();
        });

        it('reads a sentence in `error` as the reason, not as a code', async () => {
            const fetchFn = mockFetch(405, { error: 'SSE not supported in stateless mode' });
            const client = createClient(fetchFn);

            const err: unknown = await client.get('/test', undefined, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect(err).toBeInstanceOf(ZarelAPIError);
            expect((err as ZarelAPIError).code).toBe('UNKNOWN');
            expect((err as ZarelAPIError).reason).toBe('SSE not supported in stateless mode');
        });

        it('counts an empty string as absent', async () => {
            const fetchFn = mockFetch(403, { error: '', error_description: '' });
            const client = createClient(fetchFn);

            const err: unknown = await client.get('/test', undefined, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect((err as ZarelAPIError).code).toBe('UNKNOWN');
            expect((err as ZarelAPIError).reason).toBe('HTTP 403: Status 403');
        });

        it('reads a top-level `message` when the body carries no envelope, and keeps it in details', async () => {
            const fetchFn = mockFetch(409, { message: 'stale', base: 'v8' });
            const client = createClient(fetchFn);

            const err: unknown = await client.get('/test', undefined, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect((err as ZarelAPIError).code).toBe('UNKNOWN');
            expect((err as ZarelAPIError).reason).toBe('stale');
            expect((err as ZarelAPIError).details).toEqual({ message: 'stale', base: 'v8' });
        });

        it('reads a JSON array body as saying nothing', async () => {
            const fetchFn = mockFetch(500, [{ error: { code: 'X', type: 'y', message: 'z' } }]);
            const client = createClient(fetchFn);

            const err: unknown = await client.get('/test', undefined, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect((err as ZarelAPIError).code).toBe('UNKNOWN');
            expect((err as ZarelAPIError).details).toBeUndefined();
        });

        it('keeps the string members of an object `error` and falls back for the rest', async () => {
            const fetchFn = mockFetch(400, { error: { code: 'BAD_REQUEST', type: 7, message: null } }, { 'x-request-id': 'req-h' });
            const client = createClient(fetchFn);

            const err: unknown = await client.get('/test', undefined, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect(err).toBeInstanceOf(ZarelAPIError);
            const apiErr = err as ZarelAPIError;
            expect(apiErr.type).toBe('unknown');
            expect(apiErr.code).toBe('BAD_REQUEST');
            expect(apiErr.reason).toBe('HTTP 400: Status 400');
            expect(apiErr.requestId).toBe('req-h');
        });

        it('keeps a JSON-RPC integer `code` as its decimal text', async () => {
            const fetchFn = mockFetch(413, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } });
            const client = createClient(fetchFn);

            const err: unknown = await client.post('/test', {}, { operationId: 'testOp' }).catch((e: unknown) => e);
            expect(err).toBeInstanceOf(ZarelAPIError);
            expect((err as ZarelAPIError).code).toBe('-32600');
            expect((err as ZarelAPIError).reason).toBe('Invalid Request');
        });

        it('carries the MCP route\'s OAuth 401 description into the ZarelAuthError', async () => {
            const fetchFn = mockFetch(401, { error: 'invalid_token', error_description: 'token expired' });
            const client = createClient(fetchFn);

            const err: unknown = await client.postMcp('/runtime/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' })
                .catch((e: unknown) => e);
            expect(err).toBeInstanceOf(ZarelAuthError);
            expect((err as ZarelAuthError).reason).toBe('token expired');
        });
    });

    describe('retries', () => {
        it('retries on 500', async () => {
            const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>()
                .mockResolvedValueOnce({
                    ok: false,
                    status: 500,
                    statusText: 'Internal Server Error',
                    json: () => Promise.resolve({
                        error: { type: 'server', code: 'INTERNAL_ERROR', message: 'Oops' },
                    }),
                    headers: new Headers(),
                } as Response)
                .mockResolvedValueOnce({
                    ok: true,
                    status: 200,
                    json: () => Promise.resolve({ success: true }),
                    headers: new Headers(),
                } as Response);

            const client = new FetchClient({
                baseUrl: 'https://api.test.com/v1',
                token: 'test-token',
                maxRetries: 1,
                retryDelay: 10,
                fetch: fetchFn,
                operations: OPS,
            });

            const result = await client.get('/test', undefined, { operationId: 'testOp' });
            // 2nd response is {success:true} with no data → unwraps to undefined.
            expect(result).toBeUndefined();
            expect(fetchFn).toHaveBeenCalledTimes(2);
        });

        // A write is sent again only where its server answers a replay of the key. A 5xx
        // does not say whether the write happened, so any other write is sent once.
        describe('a write is retried only when its operation declares Idempotency-Key', () => {
            const WRITE_OPS = {
                plainWrite: { unwrap: true, credential: true, idempotent: false },
                keyedWrite: { unwrap: true, credential: true, idempotent: true },
            } as const;
            const unavailable = (): MockFetch => mockFetch(503, {
                error: { type: 'server', code: 'NO_LLM_SERVICE_ANSWERED', message: 'Unavailable' },
            });
            const writeClient = (fetchFn: MockFetch): FetchClient => new FetchClient({
                baseUrl: 'https://api.test.com/v1', token: 'test-token', maxRetries: 3, retryDelay: 1,
                fetch: fetchFn, operations: WRITE_OPS,
            });
            const keysSent = (fetchFn: MockFetch): string[] => fetchFn.mock.calls.map(
                ([, init]) => (init?.headers as Record<string, string>)['Idempotency-Key'] ?? '');

            it.each([
                ['POST', (c: FetchClient): Promise<unknown> => c.post('/w', { a: 1 }, { operationId: 'plainWrite' })],
                ['PUT', (c: FetchClient): Promise<unknown> => c.put('/w', { a: 1 }, { operationId: 'plainWrite' })],
                ['PATCH', (c: FetchClient): Promise<unknown> => c.patch('/w', { a: 1 }, { operationId: 'plainWrite' })],
                ['DELETE', (c: FetchClient): Promise<unknown> => c.del('/w', { operationId: 'plainWrite' })],
            ])('sends a %s whose operation declares no key once, and throws its 503', async (_method, call) => {
                const fetchFn = unavailable();
                await expect(call(writeClient(fetchFn))).rejects.toThrow(ZarelAPIError);
                expect(fetchFn).toHaveBeenCalledTimes(1);
            });

            it('sends a keyed write again while its first attempt is still running, under one key, and answers what that ends with', async () => {
                const inProgress = { ok: false, status: 409, statusText: 'Conflict', headers: new Headers({ 'Retry-After': '0' }),
                    json: () => Promise.resolve({ error: { type: 'conflict', code: 'idempotent_write_in_progress', message: 'running' } }) } as Response;
                const done = { ok: true, status: 200, statusText: 'OK', headers: new Headers({ 'content-type': 'application/json' }),
                    json: () => Promise.resolve({ success: true, data: { outcome: 'carried_out' } }) } as Response;
                const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>()
                    .mockResolvedValueOnce(inProgress).mockResolvedValueOnce(done);
                await expect(writeClient(fetchFn).post('/w', { a: 1 }, { operationId: 'keyedWrite' })).resolves.toEqual({ outcome: 'carried_out' });
                expect(fetchFn).toHaveBeenCalledTimes(2);
                expect(new Set(keysSent(fetchFn)).size).toBe(1);
            });

            it.each([
                ['a write that declares no key', 'plainWrite', 'idempotent_write_in_progress'],
                ['another 409 of a keyed write', 'keyedWrite', 'conflict'],
                // Carried out under the key, and its answer was a secret the server cannot repeat: a new key is the next step.
                ['a keyed write whose answer cannot be repeated', 'keyedWrite', 'idempotent_write_answer_not_repeatable'],
            ])('throws the 409 of %s at once', async (_, operationId, code) => {
                const fetchFn = mockFetch(409, { error: { type: 'conflict', code, message: 'no' } });
                await expect(writeClient(fetchFn).post('/w', { a: 1 }, { operationId: operationId as 'keyedWrite' })).rejects.toThrow(ZarelAPIError);
                expect(fetchFn).toHaveBeenCalledTimes(1);
            });

            it('sends a write that declares the key again, every attempt under one key', async () => {
                const fetchFn = unavailable();
                await expect(writeClient(fetchFn).post('/w', { a: 1 }, { operationId: 'keyedWrite' })).rejects.toThrow(ZarelAPIError);
                expect(fetchFn).toHaveBeenCalledTimes(4);
                const keys = keysSent(fetchFn);
                expect(keys[0]).not.toBe('');
                expect(new Set(keys).size).toBe(1);
            });

            it('sends a DELETE that declares the key again, every attempt under one key', async () => {
                const fetchFn = unavailable();
                await expect(writeClient(fetchFn).del('/w', { operationId: 'keyedWrite' })).rejects.toThrow(ZarelAPIError);
                expect(fetchFn).toHaveBeenCalledTimes(4);
                const keys = keysSent(fetchFn);
                expect(keys[0]).not.toBe('');
                expect(new Set(keys).size).toBe(1);
            });

            it('sends a write that declares the key once when the request carries none', async () => {
                const fetchFn = unavailable();
                await expect(writeClient(fetchFn).request({
                    method: 'POST', path: '/w', body: {}, operationId: 'keyedWrite', skipIdempotency: true,
                })).rejects.toThrow(ZarelAPIError);
                expect(fetchFn).toHaveBeenCalledTimes(1);
            });

            it('sends a write that declares no key once after a network error too', async () => {
                const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>()
                    .mockRejectedValue(new TypeError('fetch failed'));
                await expect(writeClient(fetchFn).post('/w', { a: 1 }, { operationId: 'plainWrite' })).rejects.toThrow('fetch failed');
                expect(fetchFn).toHaveBeenCalledTimes(1);
            });

            it('still retries a read whose operation declares no key', async () => {
                const fetchFn = unavailable();
                await expect(writeClient(fetchFn).get('/r', undefined, { operationId: 'plainWrite' })).rejects.toThrow(ZarelAPIError);
                expect(fetchFn).toHaveBeenCalledTimes(4);
            });
        });

        it('does NOT retry on 400', async () => {
            const fetchFn = mockFetch(400, {
                error: { type: 'validation', code: 'BAD_REQUEST', message: 'Bad' },
            });
            const client = new FetchClient({
                baseUrl: 'https://api.test.com/v1',
                token: 'test-token',
                maxRetries: 2,
                retryDelay: 10,
                fetch: fetchFn,
                operations: OPS,
            });

            await expect(client.get('/test', undefined, { operationId: 'testOp' })).rejects.toThrow(ZarelAPIError);
            expect(fetchFn).toHaveBeenCalledTimes(1);
        });

        it('does NOT retry on 401', async () => {
            const fetchFn = mockFetch(401, {
                error: { type: 'auth', code: 'UNAUTHORIZED', message: 'No' },
            });
            const client = new FetchClient({
                baseUrl: 'https://api.test.com/v1',
                token: 'test-token',
                maxRetries: 2,
                retryDelay: 10,
                fetch: fetchFn,
                operations: OPS,
            });

            await expect(client.get('/test', undefined, { operationId: 'testOp' })).rejects.toThrow(ZarelAuthError);
            expect(fetchFn).toHaveBeenCalledTimes(1);
        });
    });

    // Construction with an empty token does not throw eagerly;
    // missing-token detection happens in require-token.ts at resource-method
    // entry (with plane-specific error codes). FetchClient itself stays
    // generic about token presence and lets the server 401 if used.
    it('accepts empty token at construction (lazy validation by callers)', () => {
        expect(() => new FetchClient({
            baseUrl: 'https://api.test.com/v1',
            token: '',
            fetch: mockFetch(200, {}),
            operations: OPS,
        })).not.toThrow();
    });
});
