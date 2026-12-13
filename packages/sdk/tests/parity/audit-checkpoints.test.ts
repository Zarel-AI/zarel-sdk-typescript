// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * SDK parity for `client.runtime.audit.checkpoints(log, params)`, on the client the SDK
 * itself builds: `fetch` is stubbed at the network edge, and everything between it and the
 * resource is the SDK's own.
 */
import { Zarel } from '../../src/client';
import { AUDIT_LOG_NAMES } from '../../src';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

const PAGE = {
    log: 'channels',
    checkpoints: [{
        tenant_name: 't', log_name: 'channels', seq: 3, head_hash: 'h', prev_checkpoint_hash: null,
        checkpoint_hash: 'c', window_id: '2026100710', kid: 'k_1', signature_b64: 's', signed_at: '2026-10-07T10:00:00.000Z',
    }],
    anchors: { schema_version: 1, merkle_scheme: 'rfc6962', window_anchors: [], inclusions: [] },
    next_cursor: 'abc',
};

function makeZarel(fetchFn: MockFetch): Zarel {
    return new Zarel({ runtimeToken: 'anon-token', runtimeBaseUrl: 'https://t.test/v1', maxRetries: 0, fetch: fetchFn });
}

describe('runtime.audit.checkpoints', () => {
    it('GETs the chain\'s checkpoints with the range, page size and cursor, and unwraps the envelope', async () => {
        const fetchFn: MockFetch = jest.fn((_input: string | URL | Request, _init?: RequestInit) => Promise.resolve(new Response(
            JSON.stringify({ success: true, data: PAGE }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
        const page = await makeZarel(fetchFn).runtime.audit.checkpoints('channels', { from: 1, to: 9, limit: 50, cursor: 'xyz' });
        expect(page).toEqual(PAGE);
        const url = new URL(fetchFn.mock.calls[0]![0] as string);
        expect(url.pathname).toBe('/v1/runtime/audit/channels/checkpoints');
        expect(Object.fromEntries(url.searchParams)).toEqual({ from: '1', to: '9', limit: '50', cursor: 'xyz' });
        expect((fetchFn.mock.calls[0]![1]!.headers as Record<string, string>).Authorization).toBe('Bearer anon-token');
    });

    it('names every chain the document publishes', () => {
        expect([...AUDIT_LOG_NAMES].sort()).toEqual(['approval_requests', 'budgets', 'channels', 'confirmations', 'decisions', 'flows', 'payments', 'publications', 'state_machine']);
    });
});

describe('runtime.audit.coverage', () => {
    it('GETs the window and unwraps the envelope', async () => {
        const body = { from: '2026-09-01T00:00:00.000Z', to: '2026-10-01T00:00:00.000Z', tables: [], totals: { mirror_rows: 0, attested_rows: 0 } };
        const fetchFn: MockFetch = jest.fn((_input: string | URL | Request, _init?: RequestInit) => Promise.resolve(new Response(
            JSON.stringify({ success: true, data: body }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
        expect(await makeZarel(fetchFn).runtime.audit.coverage({ from: body.from, to: body.to })).toEqual(body);
        const url = new URL(fetchFn.mock.calls[0]![0] as string);
        expect(url.pathname).toBe('/v1/runtime/audit/coverage');
        expect(Object.fromEntries(url.searchParams)).toEqual({ from: body.from, to: body.to });
    });
});
