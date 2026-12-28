// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * `client.platform` — the tenant API on platform-api's public listener.
 *
 * The real `FetchClient` runs with `fetch` stubbed at the network edge: a platform API key is exchanged
 * on its tenant's identity host and its token rides every call, an operator's token rides as given, and a
 * client with no platform credential refuses before any network I/O.
 */
import { Zarel } from '../src/client';
import { ZarelAPIError, ZarelAuthError, ZarelError } from '../src/errors';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

const PLATFORM_BASE = 'https://platform.example.com/v1';
const IDENTITY_ORIGIN = 'https://accounts.id.example.com';
const PLATFORM_KEY = 'zrl_pk_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const urlOf = (input: string | URL | Request): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
const authOf = (init: RequestInit | undefined): string | undefined => (init?.headers as Record<string, string> | undefined)?.Authorization;

function fetchOf(api: () => Response): MockFetch {
    return jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>((input) =>
        Promise.resolve(urlOf(input).endsWith('/auth/api-key') ? json({ access_token: 'pt.1', token_type: 'Bearer', expires_in: 900 }) : api()));
}

describe('client.platform', () => {
    it('exchanges a platform key on the identity host, then calls platform-api with the token it answered', async () => {
        const fetchFn = fetchOf(() => json({ tenants: [], next_cursor: null }));
        const client = new Zarel({ platformApiKey: PLATFORM_KEY, platformIdentityOrigin: IDENTITY_ORIGIN, platformBaseUrl: PLATFORM_BASE, maxRetries: 0, fetch: fetchFn });

        await client.platform.tenants.list({ limit: 5 });

        expect(fetchFn.mock.calls.map((c) => urlOf(c[0]))).toEqual([
            `${IDENTITY_ORIGIN}/auth/api-key`,
            `${PLATFORM_BASE}/platform/tenants?limit=5`,
        ]);
        expect(authOf(fetchFn.mock.calls[1]?.[1])).toBe('Bearer pt.1');
        expect(authOf(fetchFn.mock.calls[0]?.[1])).toBeUndefined();
    });

    it('sends an operator token as given and encodes a tenant name into its path', async () => {
        const fetchFn = fetchOf(() => new Response(null, { status: 204 }));
        const client = new Zarel({ platformToken: 'operator.jwt', platformBaseUrl: PLATFORM_BASE, maxRetries: 0, fetch: fetchFn });

        await expect(client.platform.tenants.delete('a b')).resolves.toBeUndefined();

        const [url, init] = fetchFn.mock.calls[0] ?? [];
        expect(urlOf(url as string)).toBe(`${PLATFORM_BASE}/platform/tenants/a%20b`);
        expect(init?.method).toBe('DELETE');
        expect(authOf(init)).toBe('Bearer operator.jwt');
    });

    it('answers a refusal as a ZarelAPIError carrying the platform\'s own status and code', async () => {
        const fetchFn = fetchOf(() => json({ error: { code: 'tenant-name-conflict', message: 'taken' } }, 409));
        const client = new Zarel({ platformToken: 'operator.jwt', platformBaseUrl: PLATFORM_BASE, maxRetries: 0, fetch: fetchFn });

        const refused: unknown = await client.platform.tenants.availability('acme').catch((e: unknown) => e);

        expect(refused).toBeInstanceOf(ZarelAPIError);
        expect(refused).toMatchObject({ status: 409, code: 'tenant-name-conflict' });
    });

    it('refuses before any network I/O when it holds no platform credential', async () => {
        const fetchFn = fetchOf(() => json({}));
        const client = new Zarel({ platformBaseUrl: PLATFORM_BASE, fetch: fetchFn });

        await expect(client.platform.tenants.list()).rejects.toMatchObject({ code: 'platform_token_missing' });
        await expect(client.platform.tenants.list()).rejects.toBeInstanceOf(ZarelAuthError);
        expect(fetchFn).not.toHaveBeenCalled();
    });

    it('refuses two credentials for the plane, and a key with no identity host to exchange on', () => {
        expect(() => new Zarel({ platformToken: 't', platformApiKey: PLATFORM_KEY, platformIdentityOrigin: IDENTITY_ORIGIN })).toThrow(ZarelError);
        expect(() => new Zarel({ platformApiKey: PLATFORM_KEY })).toThrow(ZarelError);
    });
});

describe('client.platform — every operation\'s wire', () => {
    const cases: ReadonlyArray<readonly [string, (c: Zarel) => Promise<unknown>, string, string, unknown]> = [
        ['create', (c): Promise<unknown> => c.platform.tenants.create({ tenant_name: 'acme', owner_bounds: { webhooks_enabled: false }, owner_user_name: 'o' }), 'POST', '/platform/tenants', { tenant_name: 'acme', owner_bounds: { webhooks_enabled: false }, owner_user_name: 'o' }],
        ['setStatus', (c): Promise<unknown> => c.platform.tenants.setStatus('acme', 'inactive'), 'PATCH', '/platform/tenants/acme/status', { status: 'inactive' }],
        ['birthSetup', (c): Promise<unknown> => c.platform.tenants.birthSetup('acme', { contract: { structural: 'y' } }), 'POST', '/platform/tenants/acme/birth-setup', { contract: { structural: 'y' } }],
        ['grantCopy', (c): Promise<unknown> => c.platform.tenants.grantCopy('src', 'dst', 'contract'), 'PUT', '/platform/tenants/src/copy-grants/dst/contract', undefined],
        ['revokeCopy', (c): Promise<unknown> => c.platform.tenants.revokeCopy('src', 'dst', 'data'), 'DELETE', '/platform/tenants/src/copy-grants/dst/data', undefined],
        ['listDomains', (c): Promise<unknown> => c.platform.tenants.listDomains('acme'), 'GET', '/platform/tenants/acme/domains', undefined],
        ['addDomain', (c): Promise<unknown> => c.platform.tenants.addDomain('acme', 'agent.example.com'), 'PUT', '/platform/tenants/acme/domains/agent.example.com', undefined],
        ['removeDomain', (c): Promise<unknown> => c.platform.tenants.removeDomain('acme', 'agent.example.com'), 'DELETE', '/platform/tenants/acme/domains/agent.example.com', undefined],
        ['endBirth', (c): Promise<unknown> => c.platform.tenants.endBirth('acme'), 'POST', '/platform/tenants/acme/birth-end', undefined],
        ['ownerSeed', (c): Promise<unknown> => c.platform.tenants.ownerSeed('acme', { owner_bounds: { webhooks_enabled: false }, owner_user_name: 'o' }), 'POST', '/platform/tenants/acme/owner-seed', { owner_bounds: { webhooks_enabled: false }, owner_user_name: 'o' }],
        ['ownerInvariant', (c): Promise<unknown> => c.platform.tenants.ownerInvariant('acme'), 'GET', '/platform/tenants/acme/owner-invariant', undefined],
        ['issueOwnerInvitation', (c): Promise<unknown> => c.platform.tenants.issueOwnerInvitation('acme', 'o', { ttlSeconds: 60 }), 'POST', '/platform/tenants/acme/owner-invitation', { owner_name: 'o', ttl_seconds: 60 }],
        ['issuePlatformKey', (c): Promise<unknown> => c.platform.tenants.issuePlatformKey('acme', 'k'), 'POST', '/platform/tenants/acme/platform-keys', { name: 'k' }],
        ['availability', (c): Promise<unknown> => c.platform.tenants.availability('acme'), 'GET', '/platform/tenants/acme/availability', undefined],
        ['resourceLimits.set', (c): Promise<unknown> => c.platform.resourceLimits.set('acme', 'records', { max_count: 3 }), 'PUT', '/platform/tenants/acme/resource-limits/records', { max_count: 3 }],
        ['jobs.replay', (c): Promise<unknown> => c.platform.jobs.replay('q.dlq::1'), 'POST', '/platform/jobs/replay', { job_id: 'q.dlq::1' }],
        ['lifecycle.intake', (c): Promise<unknown> => c.platform.lifecycle.intake({ tenant_name: 'acme', op: 'soft_delete', payload: {} }), 'POST', '/platform/lifecycle-intake', { tenant_name: 'acme', op: 'soft_delete', payload: {} }],
    ];

    it.each(cases)('%s', async (_name, call, method, path, body) => {
        const fetchFn = fetchOf(() => json({}));
        await call(new Zarel({ platformToken: 't', platformBaseUrl: PLATFORM_BASE, maxRetries: 0, fetch: fetchFn }));

        const [url, init] = fetchFn.mock.calls[0] ?? [];
        expect(init?.method).toBe(method);
        expect(new URL(urlOf(url as string)).pathname).toBe(`/v1${path}`);
        if (body !== undefined) expect(JSON.parse(init?.body as string)).toEqual(body);
    });
});

