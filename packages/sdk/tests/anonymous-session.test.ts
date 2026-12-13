// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * A reader with no account, through the SDK.
 *
 * The OpenAPI document declares `security: []` on the operations that need no credential, and the
 * generated map carries it: the transport sends no credential for those and requires none, and
 * every other operation still requires its token. `Zarel.anonymous(…)` opens the tenant's
 * anonymous session on the first request, reuses it, opens it ONCE however many requests wait on
 * it, and renews it before it expires. `fetch` is stubbed at the network edge.
 */
import { Zarel } from '../src/client';
import { ZarelAuthError } from '../src/errors';
import { RUNTIME_OPERATIONS } from '../src/generated/unwrap-map';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const session = (token: string, expiresIn = 900): Response =>
    json({ success: true, data: { access_token: token, expires_in: expiresIn, token_type: 'Bearer', user: { name: 'anonymous' } } });
const page = (): Response => json({ success: true, data: { log: 'flows', checkpoints: [], anchors: { schema_version: 1, merkle_scheme: 'rfc6962', window_anchors: [], inclusions: [] }, next_cursor: null } });

const authOf = (fetchFn: MockFetch, call: number): string | undefined =>
    (fetchFn.mock.calls[call]![1]!.headers as Record<string, string>).Authorization;
const pathOf = (fetchFn: MockFetch, call: number): string => new URL(fetchFn.mock.calls[call]![0] as string).pathname;

describe('the generated map says which operations need a credential', () => {
    it('the anonymous session, health and the trust keys declare none; the published heads do', () => {
        expect(RUNTIME_OPERATIONS.getAnonymousSession.credential).toBe(false);
        expect(RUNTIME_OPERATIONS.getTrustKeysManifest.credential).toBe(false);
        expect(RUNTIME_OPERATIONS.listAuditCheckpoints.credential).toBe(true);
    });
});

describe('the transport honours it', () => {
    it('a client with no token opens the anonymous session, with no Authorization header', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>(() => Promise.resolve(session('anon.1')));
        const zarel = new Zarel({ runtimeBaseUrl: 'https://acme.test/v1', maxRetries: 0, fetch: fetchFn });
        await expect(zarel.runtime.session.anonymous()).resolves.toMatchObject({ access_token: 'anon.1' });
        expect(pathOf(fetchFn, 0)).toBe('/v1/auth/anonymous');
        expect(authOf(fetchFn, 0)).toBeUndefined();
    });

    it('an operation that declares a credential still requires one', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>(() => Promise.resolve(page()));
        const zarel = new Zarel({ runtimeBaseUrl: 'https://acme.test/v1', maxRetries: 0, fetch: fetchFn });
        await expect(zarel.runtime.audit.checkpoints('flows')).rejects.toBeInstanceOf(ZarelAuthError);
        expect(fetchFn).not.toHaveBeenCalled();
    });
});

describe('Zarel.anonymous', () => {
    afterEach(() => jest.useRealTimers());

    it('opens the session on the first request, then reads with it', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>()
            .mockResolvedValueOnce(session('anon.1'))
            .mockResolvedValueOnce(page());
        const zarel = Zarel.anonymous({ runtimeBaseUrl: 'https://acme.test/v1', maxRetries: 0, fetch: fetchFn });
        await zarel.runtime.audit.checkpoints('flows');
        expect([pathOf(fetchFn, 0), pathOf(fetchFn, 1)]).toEqual(['/v1/auth/anonymous', '/v1/runtime/audit/flows/checkpoints']);
        expect(authOf(fetchFn, 0)).toBeUndefined();
        expect(authOf(fetchFn, 1)).toBe('Bearer anon.1');
    });

    it('opens it ONCE for concurrent requests, and reuses it', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>(
            (input) => Promise.resolve(new URL(input as string).pathname.endsWith('/auth/anonymous') ? session('anon.1') : page()),
        );
        const zarel = Zarel.anonymous({ runtimeBaseUrl: 'https://acme.test/v1', maxRetries: 0, fetch: fetchFn });
        await Promise.all([zarel.runtime.audit.checkpoints('flows'), zarel.runtime.audit.checkpoints('flows'), zarel.runtime.audit.checkpoints('flows')]);
        await zarel.runtime.audit.checkpoints('flows');
        const opens = fetchFn.mock.calls.filter((c) => new URL(c[0] as string).pathname.endsWith('/auth/anonymous'));
        expect(opens).toHaveLength(1);
    });

    it('renews the session before it expires', async () => {
        jest.useFakeTimers({ now: new Date('2026-10-07T10:00:00.000Z') });
        let n = 0;
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>(
            (input) => Promise.resolve(new URL(input as string).pathname.endsWith('/auth/anonymous') ? session(`anon.${++n}`, 900) : page()),
        );
        const zarel = Zarel.anonymous({ runtimeBaseUrl: 'https://acme.test/v1', maxRetries: 0, fetch: fetchFn });
        await zarel.runtime.audit.checkpoints('flows');
        jest.setSystemTime(new Date('2026-10-07T10:14:45.000Z')); // inside the renewal margin of a 900 s session
        await zarel.runtime.audit.checkpoints('flows');
        const reads = fetchFn.mock.calls.map((c, i) => [pathOf(fetchFn, i), authOf(fetchFn, i)] as const).filter(([p]) => p.endsWith('/checkpoints'));
        expect(reads.map(([, a]) => a)).toEqual(['Bearer anon.1', 'Bearer anon.2']);
    });

    it('drops a session the server refuses: that request fails, the next opens a new one', async () => {
        let n = 0;
        let refuse = false;
        const seen: number[] = [];
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>((input) => {
            if (new URL(input as string).pathname.endsWith('/auth/anonymous')) return Promise.resolve(session(`anon.${++n}`));
            if (refuse) {
                refuse = false;
                return Promise.resolve(new Response(JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'revoked' } }), { status: 401, headers: { 'Content-Type': 'application/json' } }));
            }
            return Promise.resolve(page());
        });
        const zarel = Zarel.anonymous({
            runtimeBaseUrl: 'https://acme.test/v1', maxRetries: 0, fetch: fetchFn,
            // The caller's own observer still sees every response.
            interceptors: { onResponse: (ctx) => { seen.push(ctx.status); } },
        });
        await zarel.runtime.audit.checkpoints('flows');
        refuse = true;
        await expect(zarel.runtime.audit.checkpoints('flows')).rejects.toBeInstanceOf(ZarelAuthError);
        await zarel.runtime.audit.checkpoints('flows');
        const reads = fetchFn.mock.calls.map((c, i) => [pathOf(fetchFn, i), authOf(fetchFn, i)] as const).filter(([p]) => p.endsWith('/checkpoints'));
        expect(reads.map(([, a]) => a)).toEqual(['Bearer anon.1', 'Bearer anon.1', 'Bearer anon.2']);
        expect(seen).toContain(401);
    });

    it.each([
        ['a session shorter than twice the margin', 20],
        ['a session with no lifetime', 0],
    ])('%s does not reopen before every request', async (_label, expiresIn) => {
        jest.useFakeTimers({ now: new Date('2026-10-07T10:00:00.000Z') });
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>(
            (input) => Promise.resolve(new URL(input as string).pathname.endsWith('/auth/anonymous') ? session('anon', expiresIn) : page()),
        );
        const zarel = Zarel.anonymous({ runtimeBaseUrl: 'https://acme.test/v1', maxRetries: 0, fetch: fetchFn });
        await zarel.runtime.audit.checkpoints('flows');
        await zarel.runtime.audit.checkpoints('flows');
        const opens = fetchFn.mock.calls.filter((c) => new URL(c[0] as string).pathname.endsWith('/auth/anonymous'));
        expect(opens).toHaveLength(expiresIn > 0 ? 1 : 2);
    });
});

describe('the registration status', () => {
    it('is read with the anonymous session: a page with no account asks whether it may offer registration', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>()
            .mockResolvedValueOnce(session('anon.1'))
            .mockResolvedValueOnce(json({ success: true, data: { open: false } }));
        const zarel = Zarel.anonymous({ runtimeBaseUrl: 'https://accounts.test/v1', maxRetries: 0, fetch: fetchFn });
        await expect(zarel.runtime.registration.status()).resolves.toEqual({ open: false });
        expect(pathOf(fetchFn, 1)).toBe('/v1/runtime/registration');
        expect(authOf(fetchFn, 1)).toBe('Bearer anon.1');
        expect(RUNTIME_OPERATIONS.getRegistrationStatus.credential).toBe(true);
    });
});
