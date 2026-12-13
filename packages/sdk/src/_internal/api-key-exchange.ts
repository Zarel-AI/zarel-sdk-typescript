// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * An API key, exchanged for its plane's short-lived token.
 *
 * The exchange is `POST {plane base URL}/auth/api-key` with `{ "api_key": "…" }`, answered
 * `{ access_token, token_type, expires_in }` (900 s). The HOST decides the tenant and the plane: a
 * runtime key (`zrl_sk_`) is exchanged on the app's runtime host, a contract key (`zrl_ck_`) on its
 * admin host, a platform key (`zrl_pk_`) on the identity host of the tenant that holds it, so each plane exchanges its own key at its own base URL.
 *
 * A RAW fetch, not the operations map: the route is the gateway's, not the runtime or contract
 * API's, and it answers a bare body rather than an envelope. It goes through the client's own
 * `fetch`, so a custom fetch sees it, and through NO interceptor: the key rides the body of this one
 * request and nothing else, and no hook, log or error message is handed it.
 */
import { ZarelAPIError, ZarelAuthError, ZarelTimeoutError } from '../errors';
import { errorBodyOf, errorEnvelopeOf } from './error-body';
import { renewingToken, type IssuedToken, type RenewingToken } from './renewing-token';
import { USER_AGENT } from './version';

export type ApiKeyPlane = 'runtime' | 'contract' | 'platform';

export interface ApiKeyExchangeOptions {
    /** The plane's base URL (`https://{tenant}.zarel.ai/v1`, `https://{tenant}.admin.zarel.ai/v1`); for the platform plane, the origin of its tenant's identity host (`https://{tenant}.id.zarel.ai`). */
    readonly baseUrl: string;
    readonly plane: ApiKeyPlane;
    readonly apiKey: string;
    readonly fetch: typeof globalThis.fetch;
    readonly timeout: number;
}

/** The exchange URL of a plane's base URL. */
export function apiKeyExchangeUrl(baseUrl: string): string {
    return `${baseUrl.replace(/\/+$/, '')}/auth/api-key`;
}

function isIssuedToken(body: unknown): body is IssuedToken {
    if (typeof body !== 'object' || body === null) return false;
    const record = body as Record<string, unknown>;
    return typeof record.access_token === 'string' && record.access_token !== '' && typeof record.expires_in === 'number';
}

/** What a refused exchange said, without ever reading the key back. */
async function refusalCode(response: Response): Promise<string> {
    try {
        return errorEnvelopeOf(errorBodyOf(await response.json())).code ?? 'UNKNOWN';
    } catch {
        return 'UNKNOWN';
    }
}

async function exchange(options: ApiKeyExchangeOptions): Promise<IssuedToken> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout);
    let response: Response;
    try {
        response = await options.fetch(apiKeyExchangeUrl(options.baseUrl), {
            method: 'POST',
            headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ api_key: options.apiKey }),
            signal: controller.signal,
        });
    } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') throw new ZarelTimeoutError(options.timeout);
        throw error;
    } finally {
        clearTimeout(timer);
    }
    if (response.status === 401) {
        // Every refusal is the same `invalid_api_key`, whatever its reason: unknown, revoked,
        // expired, another app's, or a key for the other plane.
        throw new ZarelAuthError('unauthorized', `the ${options.plane} API key was refused by the exchange`);
    }
    if (!response.ok) {
        const code = await refusalCode(response);
        throw new ZarelAPIError(
            response.status,
            'api_key_exchange_error',
            code,
            `the ${options.plane} API key exchange failed (HTTP ${response.status})`,
            response.headers.get('x-request-id') ?? undefined,
        );
    }
    const body: unknown = await response.json();
    if (!isIssuedToken(body)) {
        throw new ZarelAPIError(
            response.status,
            'api_key_exchange_error',
            'malformed_exchange_response',
            `the ${options.plane} API key exchange answered no token`,
        );
    }
    return body;
}

/** A plane credential from an API key: exchanged on first use, renewed before it expires. */
export function apiKeyCredential(options: ApiKeyExchangeOptions): RenewingToken {
    return renewingToken(() => exchange(options));
}
