// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * An edge's one way of asking custody: a JSON `POST` under the edge's own secret, never following a redirect, under a
 * timeout. It answers the status and the body as custody sent them and reads nothing into either: what a refusal means is the
 * edge's own. A secret is never in anything it throws.
 */

export interface CustodyPostOptions {
    /** `http://host:port` of edge-custody on the stack's network. */
    readonly baseUrl: string;
    /** The edge's own secret, which opens its routes and nothing else of custody. */
    readonly secret: string;
    readonly timeoutMs: number;
}

export interface CustodyAnswer {
    readonly status: number;
    /** The JSON object custody answered; empty when it answered none. */
    readonly body: Readonly<Record<string, unknown>>;
}

export async function custodyPost(options: CustodyPostOptions, path: string, payload: Readonly<Record<string, string>>): Promise<CustodyAnswer> {
    const response = await fetch(new URL(path, options.baseUrl), {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${options.secret}` },
        body: JSON.stringify(payload),
        redirect: 'manual',
        signal: AbortSignal.timeout(options.timeoutMs),
    });
    const answer: unknown = await response.json().catch(() => null);
    return { status: response.status, body: typeof answer === 'object' && answer !== null && !Array.isArray(answer) ? (answer as Record<string, unknown>) : {} };
}
