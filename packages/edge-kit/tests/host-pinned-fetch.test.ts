// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { hostPinnedStreamingFetch } from '../src/host-pinned-fetch';

describe('the runtime fetch presents the tenant host and streams an answer that has not ended', () => {
    let server: Server;
    let origin: string;
    let seenHost: string | undefined;

    beforeAll(async () => {
        server = createServer((req, res) => {
            seenHost = req.headers.host;
            res.writeHead(200, { 'content-type': 'text/event-stream' });
            res.write('data: one\n\n');
            // Never ended: a buffering fetch would wait for it forever.
            res.on('close', () => undefined);
        });
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });

    it('sends the pinned Host and hands back the first chunk while the stream stays open', async () => {
        const controller = new AbortController();
        const response = await hostPinnedStreamingFetch('acme.zarel.local')(`${origin}/runtime/payments/directives/stream`, { signal: controller.signal });
        const reader = (response.body as ReadableStream<Uint8Array>).getReader();
        const first = await reader.read();
        expect(Buffer.from(first.value ?? new Uint8Array()).toString()).toBe('data: one\n\n');
        expect(seenHost).toBe('acme.zarel.local');
        controller.abort();
        await reader.read().catch(() => undefined);
    });
});
