// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// Authorization-matrices SDK surface.
//
// The authorization surface is ONE path-addressed resource:
// `contract.authorization.*(role, on-path)` mapping to
// `/contract/authorization/{role}/<on-path>`. This asserts that surface
// (grant=POST, replace=PUT, merge=PATCH, revoke=DELETE), the read-only ceiling
// introspection (GET), and that the earlier plane-partitioned `policies` namespace
// is gone from the SDK.

import { Zarel } from '../src/client';
import { GRANT_EDIT_ATTEMPTS } from '../src/resources/authorization';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

function okFetch(): MockFetch {
    return jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ success: true, data: [] }),
        headers: new Headers(),
    } as Response);
}

function call(fetchFn: MockFetch, i = 0): { method: string; path: string; body: unknown } {
    const [url, init] = fetchFn.mock.calls[i] as [string, RequestInit];
    return {
        method: (init?.method ?? 'GET').toUpperCase(),
        path: new URL(url).pathname,
        body: init?.body ? JSON.parse(init.body as string) : undefined,
    };
}

function ifMatchOf(fetchFn: MockFetch, i = 0): string | null {
    const [, init] = fetchFn.mock.calls[i] as [string, RequestInit];
    return new Headers(init.headers).get('If-Match');
}

function zarel(fetchFn: MockFetch): Zarel {
    return new Zarel({ tenant: 'acme', contractToken: 'ct', fetch: fetchFn });
}

describe('authorization-matrices SDK surface', () => {
    describe('contract.authorization.ceiling (read-only)', () => {
        it('get() → GET /v1/contract/authorizations/ceiling', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.ceiling.get();
            const c = call(f);
            expect(c.method).toBe('GET');
            expect(c.path).toBe('/v1/contract/authorizations/ceiling');
        });
    });

    describe('contract.authorization grants (addressed by role + on-path)', () => {
        it('create(role, grant) → POST /v1/contract/authorization/{role} (grant on a fresh on-path)', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.create('auditor', { on: 'flows', actions: [{ read: {} }] });
            const c = call(f);
            expect(c.method).toBe('POST');
            expect(c.path).toBe('/v1/contract/authorization/auditor');
            expect(c.body).toEqual({ on: 'flows', actions: [{ read: {} }] });
        });
        it('put(role, onPath, actions, version) → PUT the grant at its version', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.put('auditor', 'flows', [{ read: {} }, { update: {} }], 'v1');
            expect(ifMatchOf(f)).toBe('"v1"');
            const c = call(f);
            expect(c.method).toBe('PUT');
            expect(c.path).toBe('/v1/contract/authorization/auditor/flows');
            expect(c.body).toEqual({ actions: [{ read: {} }, { update: {} }] });
        });
        it('patch(role, onPath, actions, version) → PATCH the grant at its version (merge)', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.patch('auditor', 'flows', [{ update: {} }], 'v1');
            expect(ifMatchOf(f)).toBe('"v1"');
            const c = call(f);
            expect(c.method).toBe('PATCH');
            expect(c.path).toBe('/v1/contract/authorization/auditor/flows');
            expect(c.body).toEqual({ actions: [{ update: {} }] });
        });
        it('del(role, onPath, version) → DELETE the grant at its version (revoke)', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.del('auditor', 'flows', 'v1');
            expect(ifMatchOf(f)).toBe('"v1"');
            const c = call(f);
            expect(c.method).toBe('DELETE');
            expect(c.path).toBe('/v1/contract/authorization/auditor/flows');
        });
        it('removeActions(role, onPath, actions) → DELETE the grant naming each action', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.removeActions('clerk', 'records/orders', ['update', 'delete'], 'v1');
            expect(ifMatchOf(f)).toBe('"v1"');
            const [url, init] = f.mock.calls[0] as [string, RequestInit];
            expect((init.method ?? '').toUpperCase()).toBe('DELETE');
            const u = new URL(url);
            expect(u.pathname).toBe('/v1/contract/authorization/clerk/records/orders');
            expect(u.searchParams.getAll('actions')).toEqual(['update', 'delete']);
            expect(init.body).toBeUndefined();
        });
        it('removeActions with no action is refused before any request, never sent as a whole-grant DELETE', async () => {
            const f = okFetch();
            await expect(zarel(f).contract.authorization.removeActions('clerk', 'records/orders', [], 'v1')).rejects.toThrow(TypeError);
            expect(f).not.toHaveBeenCalled();
        });
        it('the on-path travels as real path segments (records/orders is NOT encoded)', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.del('clerk', 'records/orders', 'v1');
            expect(call(f).path).toBe('/v1/contract/authorization/clerk/records/orders');
        });
        it('no longer exposes the retired plane-partitioned policies surface', () => {
            const c = zarel(okFetch()).contract as unknown as Record<string, unknown>;
            expect(c.policies).toBeUndefined();
        });
    });

    // Regression: `list`/`get` once interpolated the `localeQuery` RECORD into the
    // path string (`…[object Object]` → 404) AND silently dropped the locale. The
    // locale is a QUERY parameter, mirroring `SpecResource.snapshotLocaleCoverage`.
    describe('contract.authorization reads (list/get) — locale is a query param, not a path segment', () => {
        function urlOf(f: MockFetch): URL {
            return new URL((f.mock.calls[0] as [string, RequestInit])[0]);
        }

        it('list(role) → GET /v1/contract/authorization/{role} with no query', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.list('auditor');
            expect(call(f).method).toBe('GET');
            const u = urlOf(f);
            expect(u.pathname).toBe('/v1/contract/authorization/auditor');
            expect(u.search).toBe('');
        });

        it('listAll() → GET /v1/contract/authorization, one request whatever the number of roles', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.listAll();
            expect(f.mock.calls).toHaveLength(1);
            expect(call(f).method).toBe('GET');
            const u = urlOf(f);
            expect(u.pathname).toBe('/v1/contract/authorization');
            expect(u.search).toBe('');
        });

        it('list(role, {locale}) → ?locale=en in the query, never [object Object] in the path', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.list('auditor', { locale: 'en' });
            const u = urlOf(f);
            expect(u.pathname).toBe('/v1/contract/authorization/auditor');
            expect(u.pathname).not.toContain('object');
            expect(u.searchParams.get('locale')).toBe('en');
        });

        it('get(role, onPath) → GET /v1/contract/authorization/{role}/{onPath} with no query', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.get('auditor', 'flows');
            expect(call(f).method).toBe('GET');
            const u = urlOf(f);
            expect(u.pathname).toBe('/v1/contract/authorization/auditor/flows');
            expect(u.search).toBe('');
        });

        it('get(role, onPath, {locale}) → ?locale=en in the query, never [object Object] in the path', async () => {
            const f = okFetch();
            await zarel(f).contract.authorization.get('auditor', 'flows', { locale: 'en' });
            const u = urlOf(f);
            expect(u.pathname).toBe('/v1/contract/authorization/auditor/flows');
            expect(u.pathname).not.toContain('object');
            expect(u.searchParams.get('locale')).toBe('en');
        });
    });
});

/**
 * `edit` against a small server: one grant, `If-Match` compared, and `land` runs ANOTHER writer between
 * this client's read and its write. Asserts what the server holds afterwards, because which calls were
 * made cannot show whether that writer's change survived.
 */
describe('contract.authorization.edit — the other writer\'s change is kept', () => {
    interface Server { actions: unknown[] | null; version: number; land: (() => void) | null; reads: Request[]; writes: number }
    const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    const refused = (status: number, code: string): Response => json(status, { error: { type: 'conflict', code, message: code } });
    /** An action as the grant holds it: a map to its qualifiers, `all` written. */
    const stmt = (action: string): Record<string, unknown> => ({ [action]: { fields: { kind: 'all' } } });
    const named = (s: Server): string[] => (s.actions ?? []).map((a) => Object.keys(a as object)[0]!);
    const held = (s: Server): unknown => ({ on: 'records/orders', actions: s.actions, version: `v${s.version}` });

    function serve(s: Server): MockFetch {
        return jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
            const method = (init?.method ?? 'GET').toUpperCase();
            if (method === 'GET') {
                s.reads.push(new Request(url as string, init));
                if (s.actions === null) return refused(404, 'NOT_FOUND');
                const answer = json(200, { success: true, data: held(s) });
                // After the snapshot above: what the client read is already stale.
                const land = s.land;
                s.land = null;
                land?.();
                return answer;
            }
            s.writes++;
            if (method === 'POST') {
                if (s.actions !== null) return refused(409, 'CONFLICT');
                s.actions = (JSON.parse(init!.body as string) as { actions: unknown[] }).actions;
                s.version++;
                return json(201, { success: true, data: held(s) });
            }
            if (s.actions === null) return refused(404, 'NOT_FOUND');
            if (new Headers(init?.headers).get('If-Match') !== `"v${s.version}"`) return refused(412, 'grant_version_mismatch');
            const removing = new URL(url as string).searchParams.getAll('actions');
            if (method === 'DELETE' && removing.length === 0) s.actions = null;
            else if (method === 'DELETE') s.actions = s.actions.filter((a) => !removing.includes(Object.keys(a as object)[0]!));
            else s.actions = [...s.actions, ...(JSON.parse(init!.body as string) as { actions: unknown[] }).actions];
            s.version++;
            return json(200, { success: true, data: held(s) });
        }) as unknown as MockFetch;
    }
    const server = (actions: unknown[] | null, land: ((s: Server) => void) | null = null): Server => {
        const s: Server = { actions: actions === null ? null : actions.map((a) => stmt(a as string)), version: 1, land: null, reads: [], writes: 0 };
        s.land = land === null ? null : (): void => { land(s); };
        return s;
    };
    const addedElsewhere = (s: Server): void => { s.actions = [...(s.actions ?? []), stmt('delete')]; s.version++; };
    const client = (s: Server): Zarel['contract']['authorization'] => zarel(serve(s)).contract.authorization;

    it('a write that lost to another writer is decided again over what that writer left', async () => {
        const s = server(['read'], addedElsewhere);
        const seen: unknown[] = [];
        const answer = await client(s).edit('clerk', 'records/orders', (current) => {
            seen.push(current?.actions.map((a) => Object.keys(a)[0]));
            return { kind: 'patch', actions: [stmt('create')] as never };
        });
        expect(answer).toEqual({ wrote: true });
        expect(named(s)).toEqual(['read', 'delete', 'create']);
        expect(seen).toEqual([['read'], ['read', 'delete']]);
    });

    it('a removal that lost is applied to what that writer left, and takes nothing it did not see', async () => {
        const s = server(['read', 'update'], addedElsewhere);
        await client(s).edit('clerk', 'records/orders', () => ({ kind: 'removeActions', actions: ['update'] }));
        expect(named(s)).toEqual(['read', 'delete']);
    });

    it('a create that lost to another writer\'s create is decided again, as an edit of what they made', async () => {
        const s = server(null);
        // The grant appears between this client's read (404) and its POST.
        const f = serve(s);
        const first = f.getMockImplementation()!;
        f.mockImplementationOnce(async (url: string | URL | Request, init?: RequestInit) => {
            const answer = await first(url, init);
            s.actions = [stmt('list')];
            s.version++;
            return answer;
        });
        const answer = await zarel(f).contract.authorization.edit('clerk', 'records/orders', (current) => (current === null
            ? { kind: 'create', grant: { on: 'records/orders', actions: [{ read: { fields: { kind: 'all' } } }] } }
            : { kind: 'patch', actions: [stmt('read')] as never }));
        expect(answer).toEqual({ wrote: true });
        expect(named(s)).toEqual(['list', 'read']);
    });

    it('a create refused 404 names a target that does not exist, which reading again cannot cure', async () => {
        const f = jest.fn(async () => (refused(404, 'NOT_FOUND'))) as unknown as MockFetch;
        await expect(zarel(f).contract.authorization.edit('clerk', 'mcp/stripe/payout', () => ({ kind: 'create', grant: { on: 'mcp/stripe/payout', actions: [{ execute: {} }] } })))
            .rejects.toMatchObject({ status: 404 });
        expect(f).toHaveBeenCalledTimes(2);
    });

    it('nothing is sent when the grant already says what the caller wants', async () => {
        const s = server(['read']);
        expect(await client(s).edit('clerk', 'records/orders', () => null)).toEqual({ wrote: false });
        expect(s.writes).toBe(0);
    });

    it('it is bounded: a grant that keeps moving rejects with the 412, and it wrote nothing', async () => {
        const s = server(['read']);
        const again = (): void => { addedElsewhere(s); s.land = again; };
        s.land = again;
        await expect(client(s).edit('clerk', 'records/orders', () => ({ kind: 'patch', actions: [stmt('create')] as never })))
            .rejects.toMatchObject({ status: 412, code: 'grant_version_mismatch' });
        expect(s.writes).toBe(GRANT_EDIT_ATTEMPTS);
        expect(named(s)).not.toContain('create');
    });

    it('a stale draft is no lost race: it rejects at once, because reading the grant cannot cure it', async () => {
        const f = jest.fn(async (_url: string | URL | Request, init?: RequestInit) => ((init?.method ?? 'GET') === 'GET'
            ? json(200, { success: true, data: { on: 'records/orders', actions: [{ read: { fields: { kind: 'all' } } }], version: 'v1' } })
            : refused(409, 'draft_stale'))) as unknown as MockFetch;
        await expect(zarel(f).contract.authorization.edit('clerk', 'records/orders', () => ({ kind: 'patch', actions: [stmt('create')] as never })))
            .rejects.toMatchObject({ status: 409, code: 'draft_stale' });
        expect(f).toHaveBeenCalledTimes(2);
    });

    it('it reads through the caller\'s draft, which is what its write is replayed over', async () => {
        const s = server(['read']);
        await client(s).edit('clerk', 'records/orders', () => null);
        expect(s.reads[0]?.headers.get('Zarel-Draft')).toBe('mine');
    });
});
