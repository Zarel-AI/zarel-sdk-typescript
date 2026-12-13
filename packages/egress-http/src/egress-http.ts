// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * An edge's HTTP client over the egress proxy (payments §13, channels): ONE implementation for every edge that
 * calls a provider's API, so a rule about the egress is built once.
 *
 * Every call to a provider is TUNNELLED through the proxy named by the edge's configuration, which judges the address
 * the connection reaches, so an adapter never opens a socket of its own. The contract of the port is what this
 * holds: a response of ANY status resolves, and a request that produced no response REJECTS. The adapter reads a
 * rejection as `unknown`, because the request may have been sent in full: a timeout, a reset after the body went
 * out, a proxy refusing the destination all look the same from here, and none of them is ever read as a refusal.
 *
 * Redirects are never followed: a provider's API answers where it is asked, and a 3xx is handed back as it is.
 * The body is read whole under a ceiling, so a hostile answer cannot fill the edge's memory.
 */

import { ProxyAgent, type Dispatcher } from 'undici';

export type EgressHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface EgressHttpRequest {
    readonly method: EgressHttpMethod;
    readonly url: string;
    readonly headers: Readonly<Record<string, string>>;
    readonly body?: string;
}

export interface EgressHttpResponse {
    readonly status: number;
    readonly headers: Readonly<Record<string, string>>;
    readonly body: string;
}

/** The edge's HTTP client. It rejects when no response arrived; a response of any status resolves. */
export interface EgressHttp {
    send(request: EgressHttpRequest): Promise<EgressHttpResponse>;
}

export interface EgressHttpOptions {
    /** `http://host:port` of the egress proxy. */
    readonly proxyUrl: string;
    /** The whole call's budget, connect and body included. */
    readonly timeoutMs: number;
    /** The most of an answer's body the edge reads. */
    readonly maxBodyBytes: number;
}

/** A proxy URL is a scheme, a host and a port, and nothing else: anything more is a typo that would route somewhere unintended. */
export function parseProxyUrl(value: string): URL {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        throw new Error('the egress proxy URL is not a URL');
    }
    if (url.protocol !== 'http:' || url.port === '' || url.username !== '' || url.password !== '' || (url.pathname !== '/' && url.pathname !== '') || url.search !== '' || url.hash !== '') {
        throw new Error('the egress proxy URL is `http://host:port` and nothing more');
    }
    return url;
}

export function egressHttp(options: EgressHttpOptions, dispatcher?: Dispatcher): EgressHttp {
    const proxy = parseProxyUrl(options.proxyUrl);
    const agent = dispatcher ?? new ProxyAgent({ uri: proxy.origin, proxyTunnel: true });

    return {
        async send(request: EgressHttpRequest): Promise<EgressHttpResponse> {
            const response = await fetch(request.url, {
                method: request.method,
                headers: { ...request.headers },
                ...(request.body === undefined ? {} : { body: request.body }),
                redirect: 'manual',
                signal: AbortSignal.timeout(options.timeoutMs),
                // Node's `fetch` takes a per-request dispatcher: the proxy tunnel.
                dispatcher: agent,
            } as RequestInit & { dispatcher: Dispatcher });
            const body = await readBounded(response, options.maxBodyBytes);
            const headers: Record<string, string> = {};
            response.headers.forEach((value, name) => { headers[name.toLowerCase()] = value; });
            return { status: response.status, headers, body };
        },
    };
}

async function readBounded(response: Response, max: number): Promise<string> {
    if (response.body === null) return '';
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
        size += next.value.byteLength;
        if (size > max) {
            await reader.cancel();
            // An answer too large to read is no answer the adapter can read: the caller rejects, which is `unknown`.
            throw new Error('the provider answered more than the edge reads');
        }
        chunks.push(next.value);
    }
    return Buffer.concat(chunks).toString('utf8');
}
