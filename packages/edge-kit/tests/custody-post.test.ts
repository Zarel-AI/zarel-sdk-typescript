// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { custodyPost } from '../src/custody-post';

function stub(answer: (auth: string | undefined, body: string) => { status: number; json?: unknown; headers?: Record<string, string> }): Promise<{ server: Server; url: string }> {
    return new Promise((resolve) => {
        const server = createServer((req, res) => {
            const chunks: Buffer[] = [];
            req.on('data', (c: Buffer) => chunks.push(c));
            req.on('end', () => {
                const a = answer(req.headers.authorization, Buffer.concat(chunks).toString());
                res.writeHead(a.status, { 'content-type': 'application/json', ...(a.headers ?? {}) });
                res.end(a.json === undefined ? '' : JSON.stringify(a.json));
            });
        });
        server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }));
    });
}

describe('an edge asks custody under its own secret', () => {
    it('posts the payload as JSON with the bearer and answers the status and the body as sent', async () => {
        const { server, url } = await stub((auth, body) => ({ status: 200, json: { auth, body } }));
        try {
            const answer = await custodyPost({ baseUrl: url, secret: 's3', timeoutMs: 2000 }, '/internal/x', { tenant: 'acme' });
            expect(answer).toEqual({ status: 200, body: { auth: 'Bearer s3', body: '{"tenant":"acme"}' } });
        } finally { server.close(); }
    });

    it('answers an empty body for a non-object answer, and never follows a redirect', async () => {
        const redirect = await stub(() => ({ status: 302, headers: { location: 'http://127.0.0.1:1/' }, json: [1] }));
        try {
            expect(await custodyPost({ baseUrl: redirect.url, secret: 's', timeoutMs: 2000 }, '/a', {})).toEqual({ status: 302, body: {} });
        } finally { redirect.server.close(); }
    });
});
