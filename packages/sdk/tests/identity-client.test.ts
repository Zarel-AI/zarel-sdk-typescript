// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { describe, expect, it } from '@jest/globals';
import { thrownTextOf } from '../src/errors';
import { DEVICE_CODE_GRANT, IdentityClient, IdentityRefusal, IdentityUnreachable } from '../src/identity';

const ISSUER = 'https://acme.id.zarel.local';

interface Call { readonly url: string; readonly init: RequestInit; readonly form: URLSearchParams }

function transport(answer: { status: number; body?: unknown } | Error): { fetch: typeof globalThis.fetch; calls: Call[] } {
    const calls: Call[] = [];
    const fetch = (async (input: string | URL, init?: RequestInit) => {
        calls.push({ url: String(input), init: init ?? {}, form: new URLSearchParams(typeof init?.body === 'string' ? init.body : '') });
        if (answer instanceof Error) throw answer;
        return new Response(answer.body === undefined ? '' : JSON.stringify(answer.body), { status: answer.status });
    }) as typeof globalThis.fetch;
    return { fetch, calls };
}

const client = (fetch: typeof globalThis.fetch): IdentityClient => new IdentityClient({ issuer: `${ISSUER}/`, clientId: 'desk', fetch });

describe('the identity client', () => {
    it('builds the authorization request with a PKCE S256 challenge of the verifier it hands back', async () => {
        const request = await client(transport({ status: 200 }).fetch).authorizationRequest({
            redirectUri: 'https://acme.zarel.local/callback', resources: ['https://a', 'https://b'], prompt: 'create', view: 'redeem',
        });
        const url = new URL(request.url);
        expect(url.origin + url.pathname).toBe(`${ISSUER}/oidc/auth`);
        expect(url.searchParams.get('client_id')).toBe('desk');
        expect(url.searchParams.get('code_challenge_method')).toBe('S256');
        expect(url.searchParams.getAll('resource')).toEqual(['https://a', 'https://b']);
        expect(url.searchParams.get('state')).toBe(request.state);
        expect(url.searchParams.get('prompt')).toBe('create');
        const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(request.verifier));
        expect(url.searchParams.get('code_challenge')).toBe(Buffer.from(digest).toString('base64url'));
        expect(url.searchParams.has('login_hint')).toBe(false);
        // Neither the language nor the theme is invented: the provider then reads the browser's.
        expect(url.searchParams.has('ui_locales')).toBe(false);
        expect(url.searchParams.has('theme')).toBe(false);
    });

    it('carries the language and the theme the application is in, so the sign-in pages open in them', async () => {
        const request = await client(transport({ status: 200 }).fetch).authorizationRequest({
            redirectUri: 'https://acme.zarel.local/callback', resources: ['https://a'], uiLocales: 'es', theme: 'dark',
        });
        const url = new URL(request.url);
        expect(url.searchParams.get('ui_locales')).toBe('es');
        expect(url.searchParams.get('theme')).toBe('dark');
    });

    it('exchanges a code, omitting credentials, and reads the tokens', async () => {
        const t = transport({ status: 200, body: { access_token: 'a', expires_in: 60, refresh_token: 'r', id_token: 'i', extra: 1 } });
        const tokens = await client(t.fetch).exchangeCode({ code: 'c', verifier: 'v', redirectUri: 'https://x/cb', resource: 'https://p' });
        expect(tokens).toEqual({ access_token: 'a', expires_in: 60, refresh_token: 'r', id_token: 'i' });
        const [call] = t.calls;
        expect(call?.url).toBe(`${ISSUER}/oidc/token`);
        expect(call?.init.credentials).toBe('omit');
        expect(Object.fromEntries(call?.form ?? [])).toEqual({
            client_id: 'desk', grant_type: 'authorization_code', code: 'c', code_verifier: 'v', redirect_uri: 'https://x/cb', resource: 'https://p',
        });
    });

    it('refreshes, and polls the device grant, by the form each names', async () => {
        const t = transport({ status: 200, body: { access_token: 'a', expires_in: 1 } });
        await client(t.fetch).refresh('rt', 'https://p');
        await client(t.fetch).pollDeviceToken('dc', 'https://p');
        expect(Object.fromEntries(t.calls[0]?.form ?? [])).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'rt' });
        expect(Object.fromEntries(t.calls[1]?.form ?? [])).toMatchObject({ grant_type: DEVICE_CODE_GRANT, device_code: 'dc' });
    });

    it('reads a refusal by its error code, and its words only through reason', async () => {
        const t = transport({ status: 400, body: { error: 'invalid_target', error_description: 'jane@example.com may not' } });
        const refusal = await client(t.fetch).refresh('rt', 'https://p').catch((e: unknown) => e);
        expect(refusal).toBeInstanceOf(IdentityRefusal);
        expect(refusal).toMatchObject({ code: 'invalid_target', status: 400 });
        expect((refusal as Error).message).toBe('The identity provider refused');
        expect(thrownTextOf(refusal)).toBe('invalid_target: jane@example.com may not');
    });

    it('names a refusal with no error code by its status, and a token answer without a token a fault', async () => {
        const none = await client(transport({ status: 502 }).fetch).refresh('rt', 'p').catch((e: unknown) => e);
        expect(none).toMatchObject({ code: 'http_502', status: 502 });
        const bare = await client(transport({ status: 200, body: {} }).fetch).refresh('rt', 'p').catch((e: unknown) => e);
        expect(bare).toMatchObject({ code: 'invalid_response' });
    });

    it('answers a transport failure as unreachable, carrying none of its words', async () => {
        const down = await client(transport(new Error('connect ECONNREFUSED 10.0.0.1')).fetch).refresh('rt', 'p').catch((e: unknown) => e);
        expect(down).toBeInstanceOf(IdentityUnreachable);
        expect(JSON.stringify(down) + (down as Error).message).not.toContain('10.0.0.1');
    });

    it('names the transport\'s own code in the reason of an unreachable provider', async () => {
        const refused = Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:443'), { code: 'ECONNREFUSED' }) });
        const down = await client(transport(refused).fetch).refresh('rt', 'p').catch((e: unknown) => e);
        expect(thrownTextOf(down)).toBe('ECONNREFUSED');
    });

    it('keeps the answer\'s text on a refusal, so a host can tell a proxy\'s page from the provider\'s JSON', async () => {
        const html = new IdentityClient({ issuer: ISSUER, clientId: 'desk', fetch: (async () => new Response('<html>slow down</html>', { status: 503 })) as typeof globalThis.fetch });
        const refusal = await html.refresh('rt', 'p').catch((e: unknown) => e);
        expect(refusal).toMatchObject({ code: 'http_503', status: 503, body: '<html>slow down</html>' });
    });

    it('calls a transport it was handed detached, as a browser\'s fetch requires, and a default one looked up per call', async () => {
        let receiver: unknown = 'unset';
        const detached = function detachedFetch(this: unknown): Promise<Response> {
            receiver = typeof this;
            return Promise.resolve(new Response(JSON.stringify({ access_token: 'a', expires_in: 1 }), { status: 200 }));
        } as unknown as typeof globalThis.fetch;
        await client(detached).refresh('rt', 'p');
        expect(receiver).toBe('undefined');
        const original = globalThis.fetch;
        try {
            const stub = transport({ status: 200, body: { access_token: 'late', expires_in: 1 } });
            const bare = new IdentityClient({ issuer: ISSUER, clientId: 'desk' });
            globalThis.fetch = stub.fetch;
            expect((await bare.refresh('rt', 'p')).access_token).toBe('late');
        } finally {
            globalThis.fetch = original;
        }
    });

    it('starts a device authorization naming every resource, and revokes a refresh token', async () => {
        const t = transport({ status: 200, body: { device_code: 'd', user_code: 'u', verification_uri: 'https://v', expires_in: 600, interval: 5 } });
        const auth = await client(t.fetch).requestDeviceAuthorization(['https://a', 'https://b']);
        expect(auth).toEqual({ device_code: 'd', user_code: 'u', verification_uri: 'https://v', expires_in: 600, interval: 5 });
        expect(t.calls[0]?.url).toBe(`${ISSUER}/oidc/device/auth`);
        expect(t.calls[0]?.form.getAll('resource')).toEqual(['https://a', 'https://b']);
        const r = transport({ status: 200 });
        await client(r.fetch).revoke('rt');
        expect(r.calls[0]?.url).toBe(`${ISSUER}/oidc/token/revocation`);
        expect(r.calls[0]?.form.get('token_type_hint')).toBe('refresh_token');
    });

    it('builds the end-session address with the ID token as its hint', () => {
        const url = new URL(client(transport({ status: 200 }).fetch).endSessionUrl({ postLogoutRedirectUri: 'https://x/', idTokenHint: 'idt' }));
        expect(url.pathname).toBe('/oidc/session/end');
        expect(url.searchParams.get('id_token_hint')).toBe('idt');
    });
});
