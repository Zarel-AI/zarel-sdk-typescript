// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The HTTP face every edge's webhook door shares: a POST to one path shape on the tenant's own host, and `GET /health`
 * for the container's probe, which nginx never routes here. The body is read raw under a ceiling and never parsed here; the Host
 * header names the tenant, and what the delivery means is the edge's own.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

export interface WebhookRequest {
    /** The Host header, lower case. */
    readonly host: string;
    /** The first capture of the path pattern: the service or channel the delivery is for. */
    readonly name: string;
    readonly raw_body: Uint8Array;
    /** Header names in lower case. */
    readonly headers: Readonly<Record<string, string>>;
}

/** A GET at the delivery's path: a provider asking whether the address is the edge's own before it delivers anything (Meta's verification handshake). */
export interface WebhookGetRequest {
    readonly host: string;
    readonly name: string;
    /** The query's first value of each key. */
    readonly query: Readonly<Record<string, string>>;
}

/** The whole answer to a GET: a status, and the text to send with it (the challenge a provider expects echoed). */
export interface WebhookGetAnswer {
    readonly status: number;
    readonly body?: string;
}

export interface WebhookDoor {
    /** The path of a delivery, with ONE capture: the name of the service or channel. */
    readonly path: RegExp;
    readonly maxBodyBytes: number;
    /** The status to answer: the edge's whole decision. */
    readonly handle: (request: WebhookRequest) => Promise<number>;
    /** Present when the provider verifies the address with a GET; absent, a GET at the path is `405`. */
    readonly handleGet?: (request: WebhookGetRequest) => Promise<WebhookGetAnswer>;
}

const readBounded = (req: IncomingMessage, max: number): Promise<Uint8Array | null> => new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > max) { resolve(null); req.pause(); return; }
        chunks.push(chunk);
    });
    req.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
    req.on('error', reject);
});

const lowerHeaders = (req: IncomingMessage): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [name, value] of Object.entries(req.headers)) {
        if (typeof value === 'string') out[name.toLowerCase()] = value;
        else if (Array.isArray(value)) out[name.toLowerCase()] = value.join(', ');
    }
    return out;
};

const end = (res: ServerResponse, status: number): void => { res.statusCode = status; res.end(); };

export function webhookDoor(door: WebhookDoor): Server {
    return createServer((req, res) => {
        void (async (): Promise<void> => {
            const pathname = new URL(req.url ?? '/', 'http://edge.invalid').pathname;
            if (pathname === '/health' && req.method === 'GET') { end(res, 200); return; }
            const match = door.path.exec(pathname);
            if (match !== null && req.method === 'GET' && door.handleGet !== undefined) {
                const url = new URL(req.url ?? '/', 'http://edge.invalid');
                const query: Record<string, string> = {};
                for (const [key, value] of url.searchParams) if (!Object.hasOwn(query, key)) query[key] = value;
                const answer = await door.handleGet({ host: (req.headers.host ?? '').toLowerCase(), name: match[1] ?? '', query });
                res.statusCode = answer.status;
                if (answer.body !== undefined) res.setHeader('content-type', 'text/plain; charset=utf-8');
                res.end(answer.body);
                return;
            }
            if (match === null || req.method !== 'POST') { end(res, match === null ? 404 : 405); return; }
            const body = await readBounded(req, door.maxBodyBytes);
            if (body === null) {
                // The rest of the body is not read: the answer says so and closes the connection once it is sent, so the client sees the 413.
                res.setHeader('connection', 'close');
                res.once('finish', () => { req.destroy(); });
                end(res, 413);
                return;
            }
            const host = (req.headers.host ?? '').toLowerCase();
            end(res, await door.handle({ host, name: match[1] ?? '', raw_body: body, headers: lowerHeaders(req) }));
        })().catch(() => { if (!res.headersSent) end(res, 500); });
    });
}
