// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * ADR-0152 D2 — the caller's connections to person-run MCP servers, and the credential a
 * person-run server's client is stored as, through `runtime.mcpServers`.
 */
import { Zarel } from '../src/client';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

function answering(data: unknown): MockFetch {
    return jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ success: true, data }),
        headers: new Headers(),
    } as Response);
}

function call(fetchFn: MockFetch, index = 0): { url: string; method: string; body: unknown } {
    const [input, init] = fetchFn.mock.calls[index]!;
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : undefined;
    return { url, method: init?.method ?? 'GET', body };
}

const zarelWith = (fetchFn: MockFetch): Zarel => new Zarel({ tenant: 'acme', runtimeToken: 'rt', fetch: fetchFn });

describe('runtime.mcpServers.connections', () => {
    it('starts a connection and answers the authorization URL', async () => {
        const fetchFn = answering({ authorization_url: 'https://as.example/authorize', expires_at: '2026-10-27T00:10:00Z' });
        expect(await zarelWith(fetchFn).runtime.mcpServers.connections.start('bank')).toEqual({ authorization_url: 'https://as.example/authorize', expires_at: '2026-10-27T00:10:00Z' });
        expect(call(fetchFn)).toMatchObject({ method: 'POST' });
        expect(call(fetchFn).url).toMatch(/\/runtime\/mcp\/connections\/bank$/);
    });

    it('finishes with what the authorization response carried, and nothing else', async () => {
        const fetchFn = answering({ namespace: 'bank' });
        await zarelWith(fetchFn).runtime.mcpServers.connections.finish('bank', { code: 'c', state: 's' });
        expect(call(fetchFn)).toMatchObject({ method: 'POST', body: { code: 'c', state: 's' } });
        expect(call(fetchFn).url).toMatch(/\/runtime\/mcp\/connections\/bank\/callback$/);
    });

    it('lists and revokes the caller\'s own', async () => {
        const fetchFn = answering([]);
        const zarel = zarelWith(fetchFn);
        await zarel.runtime.mcpServers.connections.list();
        await zarel.runtime.mcpServers.connections.delete('bank');
        expect(call(fetchFn, 0)).toMatchObject({ method: 'GET' });
        expect(call(fetchFn, 1)).toMatchObject({ method: 'DELETE' });
        expect(call(fetchFn, 1).url).toMatch(/\/runtime\/mcp\/connections\/bank$/);
    });
});

describe('runtime.credentials.put of an MCP server', () => {
    it('stores a person-run server\'s client, not only a bearer token, through the credential door', async () => {
        const fetchFn = answering({ namespace: 'crm' });
        await zarelWith(fetchFn).runtime.credentials.put('mcp_server', 'crm', { client_id: 'id', client_secret: 'sec', issuer: 'https://as.example' });
        expect(call(fetchFn).url).toMatch(/\/runtime\/credentials\/mcp_server\/crm$/);
        expect(call(fetchFn).body).toEqual({ client_id: 'id', client_secret: 'sec', issuer: 'https://as.example' });
    });
});
