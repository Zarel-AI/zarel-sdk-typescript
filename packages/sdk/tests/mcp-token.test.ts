// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * `runtime.mcp` calls the MCP server, which is a resource of its own with its own audience
 * (`mcp-server`): it carries `mcpToken`, never the runtime plane's token, and a
 * runtime token never reaches it.
 */
import { Zarel } from '../src/client';
import { ZarelAuthError } from '../src/errors';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

const RUNTIME_BASE = 'https://acme.example.com/v1';
const MESSAGE = { jsonrpc: '2.0' as const, id: 1, method: 'tools/list' };

function mcpFetch(): MockFetch {
    return jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>(() => Promise.resolve(
        new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { tools: [] } }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    ));
}

const authOf = (fetchFn: MockFetch, index = 0): string | undefined =>
    (fetchFn.mock.calls[index]?.[1]?.headers as Record<string, string> | undefined)?.Authorization;

describe('runtime.mcp carries mcpToken', () => {
    it('sends mcpToken to /runtime/mcp, not the runtime token', async () => {
        const fetchFn = mcpFetch();
        const zarel = new Zarel({ runtimeToken: 'runtime.jwt', mcpToken: 'mcp.jwt', runtimeBaseUrl: RUNTIME_BASE, fetch: fetchFn });
        await zarel.runtime.mcp.call(MESSAGE);
        expect(fetchFn.mock.calls[0]![0]).toBe(`${RUNTIME_BASE}/runtime/mcp`);
        expect(authOf(fetchFn)).toBe('Bearer mcp.jwt');
    });

    it('resolves a provider before the call', async () => {
        const fetchFn = mcpFetch();
        const zarel = new Zarel({ mcpToken: (): Promise<string> => Promise.resolve('mcp.fresh'), runtimeBaseUrl: RUNTIME_BASE, fetch: fetchFn });
        await zarel.runtime.mcp.call(MESSAGE);
        expect(authOf(fetchFn)).toBe('Bearer mcp.fresh');
    });

    it('with no mcpToken, refuses before any request — a runtime token is never offered in its place', async () => {
        const fetchFn = mcpFetch();
        const zarel = new Zarel({ runtimeToken: 'runtime.jwt', runtimeBaseUrl: RUNTIME_BASE, fetch: fetchFn });
        const error = await zarel.runtime.mcp.call(MESSAGE).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ZarelAuthError);
        expect((error as ZarelAuthError).code).toBe('mcp_token_missing');
        expect(fetchFn).not.toHaveBeenCalled();
    });

    it('the rest of the runtime plane keeps the runtime token', async () => {
        const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>(() => Promise.resolve(
            new Response(JSON.stringify({ success: true, data: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
        ));
        const zarel = new Zarel({ runtimeToken: 'runtime.jwt', mcpToken: 'mcp.jwt', runtimeBaseUrl: RUNTIME_BASE, maxRetries: 0, fetch: fetchFn });
        await zarel.runtime.tools.list();
        expect(authOf(fetchFn)).toBe('Bearer runtime.jwt');
    });
});
