// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The SDK's `fetch` for a tenant's runtime-api reached on the shard network (payments §13).
 *
 * runtime-api names the tenant from the request's `Host`, and the edge dials runtime-api by its internal origin, so the
 * tenant's own host rides every request as the `Host` header. The Fetch standard makes `Host` a forbidden header that
 * `fetch` silently replaces with the URL's authority, so this is built on undici's `request`. Unlike a buffering
 * wrapper it hands the body back as a STREAM: the directive stream is server-sent events that never end, and a
 * buffered body would never resolve.
 */

import { Readable } from 'node:stream';
import { request as undiciRequest, type Dispatcher } from 'undici';

export function hostPinnedStreamingFetch(host: string, dispatcher?: Dispatcher): typeof globalThis.fetch {
    return async (input, init) => {
        const outgoing = new Request(input, init);
        const headers: Record<string, string> = {};
        outgoing.headers.forEach((value, name) => { headers[name] = value; });
        headers.host = host;
        const body = outgoing.body === null ? undefined : Buffer.from(await outgoing.arrayBuffer());
        const answered = await undiciRequest(outgoing.url, {
            method: outgoing.method as Dispatcher.HttpMethod,
            headers,
            body,
            signal: outgoing.signal,
            ...(dispatcher === undefined ? {} : { dispatcher }),
        });
        const responseHeaders = new Headers();
        for (const [name, value] of Object.entries(answered.headers)) {
            if (value === undefined) continue;
            for (const one of Array.isArray(value) ? value : [value]) responseHeaders.append(name, one);
        }
        const nullBodyStatus = answered.statusCode === 204 || answered.statusCode === 205 || answered.statusCode === 304;
        if (nullBodyStatus) {
            answered.body.destroy();
            return new Response(null, { status: answered.statusCode, headers: responseHeaders });
        }
        return new Response(Readable.toWeb(answered.body) as ReadableStream<Uint8Array>, { status: answered.statusCode, headers: responseHeaders });
    };
}
