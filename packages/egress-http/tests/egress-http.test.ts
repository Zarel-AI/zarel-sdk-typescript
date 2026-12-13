// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { connect, type AddressInfo, type Socket } from 'node:net';
import { egressHttp, parseProxyUrl } from '../src/egress-http';

const closers: Array<() => void> = [];
afterEach(() => { while (closers.length > 0) closers.pop()?.(); });

const listen = (server: Server): Promise<number> => new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
    closers.push(() => { server.closeAllConnections(); server.close(); });
});

/** A CONNECT proxy that tunnels to what it is asked and records the destination, or refuses every one. */
async function proxy(refuse = false): Promise<{ url: string; connects: string[] }> {
    const connects: string[] = [];
    const server = createServer();
    server.on('connect', (req: IncomingMessage, client: Socket) => {
        connects.push(req.url ?? '');
        if (refuse) { client.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
        const [host, port] = (req.url ?? '').split(':');
        const upstream = connect(Number(port), host ?? '', () => { client.write('HTTP/1.1 200 Connection Established\r\n\r\n'); upstream.pipe(client); client.pipe(upstream); });
        upstream.on('error', () => client.destroy());
        client.on('error', () => upstream.destroy());
    });
    const port = await listen(server);
    return { url: `http://127.0.0.1:${port}`, connects };
}

async function provider(handler: Parameters<typeof createServer>[1]): Promise<string> {
    return `http://127.0.0.1:${await listen(createServer(handler))}`;
}

const OPTIONS = { timeoutMs: 2_000, maxBodyBytes: 1_024 };

describe('the edge reaches a provider only through the egress proxy', () => {
    it('tunnels the call through the proxy and hands back the status, headers and body of any answer', async () => {
        const upstream = await provider((req, res) => { res.statusCode = 402; res.setHeader('X-Seen', req.headers['idempotency-key'] as string); res.end('{"error":"declined"}'); });
        const via = await proxy();
        const http = egressHttp({ proxyUrl: via.url, ...OPTIONS });
        const answer = await http.send({ method: 'POST', url: `${upstream}/v1/charges`, headers: { 'idempotency-key': 'key-0001', 'content-type': 'application/json' }, body: '{}' });
        expect(answer).toMatchObject({ status: 402, body: '{"error":"declined"}', headers: { 'x-seen': 'key-0001' } });
        expect(via.connects).toEqual([new URL(upstream).host]);
    });

    it('rejects, which an adapter reads as `unknown`, when the proxy refuses the destination', async () => {
        const upstream = await provider((_req, res) => { res.end('reached'); });
        const via = await proxy(true);
        const http = egressHttp({ proxyUrl: via.url, ...OPTIONS });
        await expect(http.send({ method: 'GET', url: `${upstream}/`, headers: {} })).rejects.toBeDefined();
        expect(via.connects).toHaveLength(1);
    });

    it('rejects a call that outlives its budget, and an answer larger than the edge reads', async () => {
        const slow = await provider(() => { /* never answers */ });
        const big = await provider((_req, res) => { res.end('x'.repeat(4_096)); });
        const via = await proxy();
        const http = egressHttp({ proxyUrl: via.url, timeoutMs: 300, maxBodyBytes: 1_024 });
        await expect(http.send({ method: 'GET', url: `${slow}/`, headers: {} })).rejects.toBeDefined();
        await expect(http.send({ method: 'GET', url: `${big}/`, headers: {} })).rejects.toThrow('more than the edge reads');
    });

    it('does not follow a redirect', async () => {
        const upstream = await provider((_req, res) => { res.statusCode = 302; res.setHeader('Location', 'http://127.0.0.1:9/'); res.end(); });
        const via = await proxy();
        const answer = await egressHttp({ proxyUrl: via.url, ...OPTIONS }).send({ method: 'GET', url: `${upstream}/`, headers: {} });
        expect(answer.status).toBe(302);
        expect(via.connects).toHaveLength(1);
    });

    it('refuses a proxy address that is anything but `http://host:port`', () => {
        expect(parseProxyUrl('http://egress-proxy:4750').port).toBe('4750');
        for (const bad of ['egress-proxy:4750', 'https://egress-proxy:4750', 'http://egress-proxy', 'http://u:p@egress-proxy:4750', 'http://egress-proxy:4750/x', 'http://egress-proxy:4750/?a=1']) {
            expect(() => parseProxyUrl(bad)).toThrow();
        }
    });
});
