// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { AddressInfo } from 'node:net';
import { webhookDoor, type WebhookRequest } from '../src/webhook-http';

async function withDoor<T>(handle: (r: WebhookRequest) => Promise<number>, run: (base: string) => Promise<T>, maxBodyBytes = 16): Promise<T> {
    const server = webhookDoor({ path: /^\/x\/([a-z]+)\/hook$/, maxBodyBytes, handle });
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    try { return await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); } finally { server.closeAllConnections(); server.close(); }
}

describe('the webhook door every edge shares', () => {
    it('answers the probe, refuses other paths and methods, and hands a delivery its host, name, raw body and lower-case headers', async () => {
        const seen: WebhookRequest[] = [];
        await withDoor(async (r) => { seen.push(r); return 204; }, async (base) => {
            expect((await fetch(`${base}/health`)).status).toBe(200);
            expect((await fetch(`${base}/other`, { method: 'POST' })).status).toBe(404);
            expect((await fetch(`${base}/x/shop/hook`)).status).toBe(405);
            const res = await fetch(`${base}/x/shop/hook`, { method: 'POST', body: 'raw', headers: { 'X-Token': 'abc' } });
            expect(res.status).toBe(204);
        });
        expect(seen).toHaveLength(1);
        expect(seen[0]).toMatchObject({ name: 'shop', headers: expect.objectContaining({ 'x-token': 'abc' }) });
        expect(Buffer.from(seen[0]!.raw_body).toString()).toBe('raw');
        expect(seen[0]!.host).toMatch(/^127\.0\.0\.1:/);
    });

    it('refuses a body over the ceiling with 413 and never asks the handler', async () => {
        let asked = 0;
        await withDoor(async () => { asked++; return 200; }, async (base) => {
            const res = await fetch(`${base}/x/shop/hook`, { method: 'POST', body: 'x'.repeat(64) }).catch(() => null);
            if (res !== null) expect(res.status).toBe(413);
        });
        expect(asked).toBe(0);
    });

    it('answers 500 when the handler throws', async () => {
        await withDoor(async () => { throw new Error('boom'); }, async (base) => {
            expect((await fetch(`${base}/x/shop/hook`, { method: 'POST', body: 'a' })).status).toBe(500);
        });
    });
});

describe('a provider that verifies the address with a GET', () => {
    async function withGet<T>(handleGet: NonNullable<Parameters<typeof webhookDoor>[0]['handleGet']>, run: (base: string) => Promise<T>): Promise<T> {
        const server = webhookDoor({ path: /^\/x\/([a-z]+)\/hook$/, maxBodyBytes: 16, handle: async () => 204, handleGet });
        await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
        try { return await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); } finally { server.closeAllConnections(); server.close(); }
    }

    it('hands the GET its host, name and first value of each query key, and answers what the handler says, body as plain text', async () => {
        const seen: unknown[] = [];
        await withGet(async (r) => { seen.push(r); return { status: 200, body: '1158201444' }; }, async (base) => {
            const res = await fetch(`${base}/x/shop/hook?hub.mode=subscribe&hub.challenge=1158201444&hub.mode=other`);
            expect(res.status).toBe(200);
            expect(await res.text()).toBe('1158201444');
            expect(res.headers.get('content-type')).toContain('text/plain');
        });
        expect(seen).toEqual([expect.objectContaining({ name: 'shop', query: { 'hub.mode': 'subscribe', 'hub.challenge': '1158201444' } })]);
    });

    it('answers a refusal with no body, and a GET of another path as 404', async () => {
        await withGet(async () => ({ status: 403 }), async (base) => {
            const res = await fetch(`${base}/x/shop/hook`);
            expect(res.status).toBe(403);
            expect(await res.text()).toBe('');
            expect((await fetch(`${base}/other`)).status).toBe(404);
        });
    });
});
