// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * A client built with an API key exchanges it for its plane's token itself.
 *
 * The real `FetchClient` runs, with `fetch` stubbed at the network edge: the exchange at
 * `POST {plane base URL}/auth/api-key`, its reuse until shortly before `expires_in`, one exchange
 * however many requests wait on it, and on a 401 from the plane one more exchange and ONE retry.
 * The key is sent to the exchange and nowhere else.
 */
import { Zarel } from '../src/client';
import { ZarelAPIError, ZarelAuthError, ZarelError } from '../src/errors';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

const RUNTIME_BASE = 'https://acme.example.com/v1';
const CONTRACT_BASE = 'https://acme.admin.example.com/v1';
const RUNTIME_KEY = 'zrl_sk_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const CONTRACT_KEY = 'zrl_ck_fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const exchanged = (token: string, expiresIn = 900): Response => json({ access_token: token, token_type: 'Bearer', expires_in: expiresIn });
const tools = (): Response => json({ success: true, data: [] });
const unauthorized = (): Response => json({ error: { type: 'authentication_error', code: 'unauthorized', message: 'token expired' } }, 401);

const urlOf = (input: string | URL | Request): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
const isExchange = (input: string | URL | Request): boolean => new URL(urlOf(input)).pathname.endsWith('/auth/api-key');
type Call = MockFetch['mock']['calls'][number];
const exchangesOf = (fetchFn: MockFetch): Call[] => fetchFn.mock.calls.filter((c) => isExchange(c[0]));
const apiCallsOf = (fetchFn: MockFetch): Call[] => fetchFn.mock.calls.filter((c) => !isExchange(c[0]));
const authOf = (call: Call | undefined): string | undefined =>
    (call?.[1]?.headers as Record<string, string> | undefined)?.Authorization;

/** A fetch whose exchange hands out `rt.1`, `rt.2`, … and whose API answers `api()`. */
function planeFetch(api: () => Response = tools, expiresIn = 900): MockFetch {
    let n = 0;
    return jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>((input) => {
        if (isExchange(input)) {
            n += 1;
            return Promise.resolve(exchanged(`rt.${n}`, expiresIn));
        }
        return Promise.resolve(api());
    });
}

const runtimeClient = (fetchFn: MockFetch): Zarel =>
    new Zarel({ runtimeApiKey: RUNTIME_KEY, runtimeBaseUrl: RUNTIME_BASE, contractBaseUrl: CONTRACT_BASE, maxRetries: 0, fetch: fetchFn });

describe('a runtime API key is exchanged for a runtime token', () => {
    afterEach(() => jest.useRealTimers());

    it('posts the key to the runtime host\'s exchange, then calls with the token it answered', async () => {
        const fetchFn = planeFetch();
        await runtimeClient(fetchFn).runtime.tools.list();

        expect(fetchFn.mock.calls.map((c) => urlOf(c[0]))).toEqual([
            `${RUNTIME_BASE}/auth/api-key`,
            `${RUNTIME_BASE}/runtime/tools`,
        ]);
        const exchange = fetchFn.mock.calls[0]![1]!;
        expect(exchange.method).toBe('POST');
        expect((exchange.headers as Record<string, string>)['Content-Type']).toBe('application/json');
        expect((exchange.headers as Record<string, string>).Authorization).toBeUndefined();
        expect(JSON.parse(exchange.body as string)).toEqual({ api_key: RUNTIME_KEY });
        expect(authOf(fetchFn.mock.calls[1])).toBe('Bearer rt.1');
    });

    it('reuses the token, and exchanges ONCE for concurrent requests', async () => {
        const fetchFn = planeFetch();
        const zarel = runtimeClient(fetchFn);
        await Promise.all([zarel.runtime.tools.list(), zarel.runtime.tools.list(), zarel.runtime.tools.list()]);
        await zarel.runtime.tools.list();

        expect(exchangesOf(fetchFn)).toHaveLength(1);
        expect(apiCallsOf(fetchFn).map(authOf)).toEqual(['Bearer rt.1', 'Bearer rt.1', 'Bearer rt.1', 'Bearer rt.1']);
    });

    it('exchanges again before the token expires — and not a moment before it has to', async () => {
        jest.useFakeTimers({ now: new Date('2026-10-15T10:00:00.000Z') });
        const fetchFn = planeFetch();
        const zarel = runtimeClient(fetchFn);
        await zarel.runtime.tools.list();

        // 14 minutes in: still the first token.
        jest.setSystemTime(new Date('2026-10-15T10:14:00.000Z'));
        await zarel.runtime.tools.list();
        expect(exchangesOf(fetchFn)).toHaveLength(1);

        // Past the token's 15 minutes, less the margin: a second exchange, and the call carries it.
        jest.setSystemTime(new Date('2026-10-15T10:14:45.000Z'));
        await zarel.runtime.tools.list();
        expect(exchangesOf(fetchFn)).toHaveLength(2);
        expect(authOf(apiCallsOf(fetchFn)[2])).toBe('Bearer rt.2');
    });

    it('keeps working past the first token\'s lifetime: an hour of calls, four exchanges', async () => {
        jest.useFakeTimers({ now: new Date('2026-10-15T10:00:00.000Z') });
        const fetchFn = planeFetch();
        const zarel = runtimeClient(fetchFn);
        for (let minute = 0; minute < 60; minute += 1) {
            jest.setSystemTime(new Date(Date.parse('2026-10-15T10:00:00.000Z') + minute * 60_000));
            await zarel.runtime.tools.list();
        }
        expect(exchangesOf(fetchFn)).toHaveLength(4);
    });

    it('on a 401 from the plane, exchanges again and retries the request ONCE', async () => {
        let apiCalls = 0;
        const fetchFn = planeFetch(() => {
            apiCalls += 1;
            return apiCalls === 1 ? unauthorized() : tools();
        });
        const zarel = runtimeClient(fetchFn);

        await expect(zarel.runtime.tools.list()).resolves.toBeDefined();
        expect(exchangesOf(fetchFn)).toHaveLength(2);
        expect(apiCallsOf(fetchFn).map(authOf)).toEqual(['Bearer rt.1', 'Bearer rt.2']);
    });

    it('a second 401 is the answer: ZarelAuthError, after exactly one retry', async () => {
        const fetchFn = planeFetch(unauthorized);
        await expect(runtimeClient(fetchFn).runtime.tools.list()).rejects.toMatchObject({ code: 'unauthorized' });
        expect(exchangesOf(fetchFn)).toHaveLength(2);
        expect(apiCallsOf(fetchFn)).toHaveLength(2);
    });

    it('a refused key is a ZarelAuthError whose text never carries the key', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>(
            () => Promise.resolve(json({ error: 'invalid_api_key' }, 401)),
        );
        const error = await runtimeClient(fetchFn).runtime.tools.list().catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ZarelAuthError);
        expect((error as ZarelAuthError).code).toBe('unauthorized');
        expect((error as ZarelAuthError).reason).toMatch(/runtime API key was refused/);
        expect((error as ZarelAuthError).reason).not.toContain(RUNTIME_KEY);
        expect((error as ZarelAuthError).message).not.toContain(RUNTIME_KEY);
        // Nothing past the exchange was attempted.
        expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('an exchange that fails otherwise is a ZarelAPIError, and the next request exchanges again', async () => {
        let n = 0;
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>((input) => {
            if (!isExchange(input)) return Promise.resolve(tools());
            n += 1;
            return Promise.resolve(n === 1 ? json({ error: 'unavailable' }, 503) : exchanged('rt.ok'));
        });
        const zarel = runtimeClient(fetchFn);
        const error = await zarel.runtime.tools.list().catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ZarelAPIError);
        expect((error as ZarelAPIError).status).toBe(503);
        expect((error as ZarelAPIError).code).toBe('unavailable');

        await zarel.runtime.tools.list();
        expect(authOf(apiCallsOf(fetchFn)[0])).toBe('Bearer rt.ok');
    });

    it('a refused exchange reads an object envelope\'s code the way every error body is read', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>((input) =>
            Promise.resolve(isExchange(input)
                ? json({ error: { type: 'unavailable', code: 'issuer_unreachable', message: 'down' } }, 503)
                : tools()));
        const error = await runtimeClient(fetchFn).runtime.tools.list().catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ZarelAPIError);
        expect((error as ZarelAPIError).code).toBe('issuer_unreachable');
    });

    it('the key reaches the exchange and nothing else — no header, no interceptor, no other request', async () => {
        const seen: string[] = [];
        const fetchFn = planeFetch();
        const zarel = new Zarel({
            runtimeApiKey: RUNTIME_KEY,
            runtimeBaseUrl: RUNTIME_BASE,
            maxRetries: 0,
            fetch: fetchFn,
            interceptors: {
                onRequest: (ctx): void => { seen.push(JSON.stringify(ctx)); },
                onResponse: (ctx): void => { seen.push(JSON.stringify(ctx)); },
            },
        });
        await zarel.runtime.tools.list();

        expect(seen.length).toBeGreaterThan(0);
        expect(seen.join('\n')).not.toContain(RUNTIME_KEY);
        const carrying = fetchFn.mock.calls.filter((c) => JSON.stringify([urlOf(c[0]), c[1]]).includes(RUNTIME_KEY));
        expect(carrying.map((c) => urlOf(c[0]))).toEqual([`${RUNTIME_BASE}/auth/api-key`]);
    });

    it('a static runtime token gets no retry on a 401 — only a key the SDK exchanges is renewed', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>(() => Promise.resolve(unauthorized()));
        const zarel = new Zarel({ runtimeToken: 'static', runtimeBaseUrl: RUNTIME_BASE, maxRetries: 0, fetch: fetchFn });
        await expect(zarel.runtime.tools.list()).rejects.toMatchObject({ code: 'unauthorized' });
        expect(fetchFn).toHaveBeenCalledTimes(1);
    });
});

describe('a contract API key is exchanged on the admin host, and only for the contract plane', () => {
    it('exchanges at the contract base URL and leaves the runtime plane without a credential', async () => {
        let n = 0;
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>((input) => {
            if (isExchange(input)) { n += 1; return Promise.resolve(exchanged(`ct.${n}`)); }
            return Promise.resolve(json({ success: true, data: [] }));
        });
        const zarel = new Zarel({ contractApiKey: CONTRACT_KEY, runtimeBaseUrl: RUNTIME_BASE, contractBaseUrl: CONTRACT_BASE, maxRetries: 0, fetch: fetchFn });

        await zarel.contract.entities.list();
        expect(fetchFn.mock.calls.map((c) => urlOf(c[0]))).toEqual([
            `${CONTRACT_BASE}/auth/api-key`,
            `${CONTRACT_BASE}/contract/entities`,
        ]);
        expect(JSON.parse(fetchFn.mock.calls[0]![1]!.body as string)).toEqual({ api_key: CONTRACT_KEY });
        expect(authOf(fetchFn.mock.calls[1])).toBe('Bearer ct.1');

        await expect(zarel.runtime.tools.list()).rejects.toMatchObject({ code: 'runtime_token_missing' });
    });

    it('two keys, two planes: each exchanged at its own host, each token on its own plane', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>((input) => {
            const url = new URL(urlOf(input));
            if (url.pathname.endsWith('/auth/api-key')) return Promise.resolve(exchanged(url.host.includes('.admin.') ? 'ct' : 'rt'));
            return Promise.resolve(json({ success: true, data: [] }));
        });
        const zarel = new Zarel({ runtimeApiKey: RUNTIME_KEY, contractApiKey: CONTRACT_KEY, runtimeBaseUrl: RUNTIME_BASE, contractBaseUrl: CONTRACT_BASE, maxRetries: 0, fetch: fetchFn });
        await zarel.runtime.tools.list();
        await zarel.contract.entities.list();
        expect(apiCallsOf(fetchFn).map(authOf)).toEqual(['Bearer rt', 'Bearer ct']);
    });
});

describe('a key and a token for the same plane are exclusive', () => {
    it.each([
        ['runtimeApiKey with runtimeToken', { runtimeApiKey: RUNTIME_KEY, runtimeToken: 'rt' }, /runtimeApiKey.*runtimeToken/],
        ['contractApiKey with contractToken', { contractApiKey: CONTRACT_KEY, contractToken: (): string => 'ct' }, /contractApiKey.*contractToken/],
        ['an API key with transportManaged', { runtimeApiKey: RUNTIME_KEY, transportManaged: true }, /transportManaged/],
    ])('%s is refused at construction', (_name, options, message) => {
        expect(() => new Zarel({ runtimeBaseUrl: RUNTIME_BASE, ...options })).toThrow(ZarelError);
        expect(() => new Zarel({ runtimeBaseUrl: RUNTIME_BASE, ...options })).toThrow(message);
    });

    it('the refusal never echoes the key', () => {
        let message = '';
        try {
            new Zarel({ runtimeApiKey: RUNTIME_KEY, runtimeToken: 'rt' });
        } catch (error) {
            message = (error as Error).message;
        }
        expect(message).not.toBe('');
        expect(message).not.toContain(RUNTIME_KEY);
    });

    it('a key for one plane and a token for the other is fine', async () => {
        const fetchFn = planeFetch();
        const zarel = new Zarel({ runtimeApiKey: RUNTIME_KEY, contractToken: 'ct', runtimeBaseUrl: RUNTIME_BASE, contractBaseUrl: CONTRACT_BASE, maxRetries: 0, fetch: fetchFn });
        await zarel.contract.entities.list();
        expect(authOf(fetchFn.mock.calls[0])).toBe('Bearer ct');
        expect(exchangesOf(fetchFn)).toHaveLength(0);
    });
});
