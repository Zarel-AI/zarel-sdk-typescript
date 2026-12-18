// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The client of a tenant's identity provider (ADR-0148): the OpenID Connect protocol of a PUBLIC
 * client — authorization code with PKCE, refresh, revocation, and the device grant (RFC 8628).
 *
 * It is the one place a browser, the CLI or a script speaks that protocol, which is why the SDK is
 * how code reaches the tenant's identity provider as well as its planes: no copy of it lives in
 * another package. Every request it makes is one `docs/api/identity-openapi.yaml` publishes
 * (`/oidc/token`, `/oidc/token/revocation`, `/oidc/device/auth`); the platform repository holds the
 * client to that document (`scripts/test/sdk-identity-client-published-paths.test.ts`).
 *
 * It holds NO state: what a caller keeps (a verifier, a refresh token) is the caller's. The
 * transport is injected, `globalThis.fetch` by default, so a host that cannot use it (a script
 * dialling a deployment's internal REST edge) hands its own. Every request omits credentials: the
 * grant is the credential. Nothing here logs or returns a token in an error; a refusal is read by
 * its RFC 6749 `error` code, never by its text.
 */
import { ZarelError } from '../errors';
import { randomToken, s256 } from './pkce';

export const DEVICE_CODE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';

/** A token endpoint's success: an access token for one resource, and maybe a (rotated) refresh token. */
export interface TokenSet {
    readonly access_token: string;
    readonly expires_in: number;
    readonly refresh_token?: string;
    readonly id_token?: string;
}

/** RFC 8628 §3.2. */
export interface DeviceAuthorization {
    readonly device_code: string;
    readonly user_code: string;
    readonly verification_uri: string;
    readonly verification_uri_complete?: string;
    readonly expires_in: number;
    readonly interval?: number;
}

/**
 * The provider answered, and refused. `code` is RFC 6749 §5.2's `error` (`invalid_grant`,
 * `invalid_target`, `authorization_pending`, `slow_down`, …), or `http_<status>` when the body named
 * none: branch on it, and on `status` (a 5xx is the provider's fault, not a refusal of the grant).
 * `reason` is the provider's `code: description`, for a person to read through `thrownTextOf`.
 */
export class IdentityRefusal extends ZarelError {
    /**
     * `body` is the answer's text as it came, for a host that must tell the provider's own JSON refusal
     * from a proxy's page in front of it (a script waiting out a REST edge's rate limit); it is not `message`,
     * which a log may hold.
     */
    constructor(readonly code: string, readonly status: number, readonly description?: string, readonly body = '') {
        super('The identity provider refused', { reason: description === undefined ? code : `${code}: ${description}` });
        this.name = 'IdentityRefusal';
    }
}

/** The provider could not be reached: the transport failed before any answer. */
export class IdentityUnreachable extends ZarelError {
    /** `reason`: the transport's own code (`ECONNREFUSED`, a TLS error's code) or the error's name — never its words. */
    constructor(reason?: string) {
        super('The identity provider could not be reached', { reason });
        this.name = 'IdentityUnreachable';
    }
}

export interface IdentityClientOptions {
    /** The tenant's identity origin (`identityHostOf`'s host): the provider's issuer. */
    readonly issuer: string;
    /** The public client the provider declares (`desk`, `dashboard`, `cli`, …). */
    readonly clientId: string;
    readonly fetch?: typeof globalThis.fetch;
}

export interface AuthorizationRequestOptions {
    readonly redirectUri: string;
    /** Every resource a token will be asked for: a renewal is refused for one the authorization did not name. */
    readonly resources: readonly string[];
    /** `openid profile` by default. */
    readonly scope?: string;
    /** `none` restores silently; `create` opens the registration view. */
    readonly prompt?: 'none' | 'login' | 'create';
    readonly loginHint?: string;
    /** Which view the sign-in page opens on. */
    readonly view?: string;
    /** The person's languages, preferred first (`ui_locales`): the sign-in pages open in the first they have. */
    readonly uiLocales?: string;
    /** The theme the application is in (`theme`): the sign-in pages open in it. */
    readonly theme?: 'light' | 'dark' | 'system';
}

/** An authorization request: where to send the person, and what the caller must keep for the exchange. */
export interface AuthorizationRequest {
    readonly url: string;
    readonly state: string;
    readonly nonce: string;
    /** The PKCE verifier the code exchange proves; keep it, never send it anywhere else. */
    readonly verifier: string;
}

export interface EndSessionOptions {
    readonly postLogoutRedirectUri: string;
    /** The session's ID token, as RP-initiated logout's hint. */
    readonly idTokenHint?: string;
}

/** A form's fields, in order; a name may repeat (`resource`, RFC 8707). */
type Form = ReadonlyArray<readonly [string, string]>;

export class IdentityClient {
    /** The caller's transport; absent, the platform's is looked up at each call, so a later stub is honoured. */
    private readonly fetchFn: typeof globalThis.fetch | undefined;

    private readonly issuer: string;

    private readonly clientId: string;

    constructor(options: IdentityClientOptions) {
        this.issuer = options.issuer.replace(/\/+$/, '');
        this.clientId = options.clientId;
        this.fetchFn = options.fetch;
    }

    /** The authorization request of the code flow (RFC 6749 §4.1.1, PKCE): navigate the person to `url`. */
    async authorizationRequest(options: AuthorizationRequestOptions): Promise<AuthorizationRequest> {
        const state = randomToken();
        const nonce = randomToken();
        const verifier = randomToken();
        const url = new URL(`${this.issuer}/oidc/auth`);
        const params: Record<string, string> = {
            client_id: this.clientId, response_type: 'code', scope: options.scope ?? 'openid profile',
            redirect_uri: options.redirectUri, code_challenge: await s256(verifier), code_challenge_method: 'S256',
            state, nonce,
        };
        for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
        for (const r of options.resources) url.searchParams.append('resource', r);
        if (options.prompt !== undefined) url.searchParams.set('prompt', options.prompt);
        if (options.loginHint !== undefined) url.searchParams.set('login_hint', options.loginHint);
        if (options.view !== undefined) url.searchParams.set('view', options.view);
        if (options.uiLocales !== undefined) url.searchParams.set('ui_locales', options.uiLocales);
        if (options.theme !== undefined) url.searchParams.set('theme', options.theme);
        return { url: url.href, state, nonce, verifier };
    }

    /** The code the callback carried, exchanged for the tokens of `resource` (RFC 6749 §4.1.3). */
    exchangeCode(input: { readonly code: string; readonly verifier: string; readonly redirectUri: string; readonly resource: string }): Promise<TokenSet> {
        return this.token([
            ['grant_type', 'authorization_code'], ['code', input.code], ['code_verifier', input.verifier],
            ['redirect_uri', input.redirectUri], ['resource', input.resource],
        ]);
    }

    /** A refresh token renewed for `resource`; the provider rotates it, and replaying one ends the grant. */
    refresh(refreshToken: string, resource: string): Promise<TokenSet> {
        return this.token([['grant_type', 'refresh_token'], ['refresh_token', refreshToken], ['resource', resource]]);
    }

    /** RFC 8628 §3.4: one poll for `resource`'s tokens; `authorization_pending` and `slow_down` are refusals to keep polling on. */
    pollDeviceToken(deviceCode: string, resource: string): Promise<TokenSet> {
        return this.token([['grant_type', DEVICE_CODE_GRANT], ['device_code', deviceCode], ['resource', resource]]);
    }

    /** RFC 8628 §3.1, naming EVERY resource the client may later renew into (RFC 8707 §2.2). */
    async requestDeviceAuthorization(resources: readonly string[], scope = 'openid profile'): Promise<DeviceAuthorization> {
        const { status, body, text } = await this.postForm('/oidc/device/auth', [
            ['scope', scope], ...resources.map((r): [string, string] => ['resource', r]),
        ]);
        if (status !== 200) throw refusalOf(status, body, text);
        if (typeof body.device_code !== 'string' || typeof body.user_code !== 'string'
            || typeof body.verification_uri !== 'string' || typeof body.expires_in !== 'number') {
            throw new IdentityRefusal('invalid_response', status, 'the device authorization answered no code');
        }
        return {
            device_code: body.device_code, user_code: body.user_code, verification_uri: body.verification_uri,
            expires_in: body.expires_in,
            ...(typeof body.verification_uri_complete === 'string' ? { verification_uri_complete: body.verification_uri_complete } : {}),
            ...(typeof body.interval === 'number' ? { interval: body.interval } : {}),
        };
    }

    /** RFC 7009: revoke a refresh token, and the grant it belongs to. */
    async revoke(refreshToken: string): Promise<void> {
        const { status, body, text } = await this.postForm('/oidc/token/revocation', [['token', refreshToken], ['token_type_hint', 'refresh_token']]);
        if (status !== 200) throw refusalOf(status, body, text);
    }

    /** RP-initiated logout's address: a navigation, which ends the session at the provider. */
    endSessionUrl(options: EndSessionOptions): string {
        const url = new URL(`${this.issuer}/oidc/session/end`);
        url.searchParams.set('client_id', this.clientId);
        url.searchParams.set('post_logout_redirect_uri', options.postLogoutRedirectUri);
        if (options.idTokenHint !== undefined) url.searchParams.set('id_token_hint', options.idTokenHint);
        return url.href;
    }

    private async token(form: Form): Promise<TokenSet> {
        const { status, body, text } = await this.postForm('/oidc/token', form);
        if (status !== 200) throw refusalOf(status, body, text);
        if (typeof body.access_token !== 'string' || typeof body.expires_in !== 'number') {
            throw new IdentityRefusal('invalid_response', status, 'the token endpoint answered no access token');
        }
        return {
            access_token: body.access_token, expires_in: body.expires_in,
            ...(typeof body.refresh_token === 'string' ? { refresh_token: body.refresh_token } : {}),
            ...(typeof body.id_token === 'string' ? { id_token: body.id_token } : {}),
        };
    }

    private async postForm(path: string, form: Form): Promise<{ status: number; body: Record<string, unknown>; text: string }> {
        let response: Response;
        // Called detached, never as a method: a browser's `fetch` refuses any receiver but the window.
        const send = this.fetchFn ?? globalThis.fetch;
        try {
            response = await send(`${this.issuer}${path}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
                body: new URLSearchParams([['client_id', this.clientId], ...form.map(([k, v]): [string, string] => [k, v])]).toString(),
                credentials: 'omit',
            });
        } catch (e) {
            throw new IdentityUnreachable(transportCodeOf(e));
        }
        let body: Record<string, unknown> = {};
        let text = '';
        try {
            text = await response.text();
            const parsed: unknown = text === '' ? null : JSON.parse(text);
            if (typeof parsed === 'object' && parsed !== null) body = parsed as Record<string, unknown>;
        } catch { /* a body that is not JSON carries no error code */ }
        return { status: response.status, body, text };
    }
}

/** The transport's own code (`ECONNREFUSED`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, …) or the error's name, never its words. */
function transportCodeOf(e: unknown): string | undefined {
    for (const candidate of [e, e instanceof Error ? e.cause : undefined]) {
        const code = typeof candidate === 'object' && candidate !== null ? (candidate as { code?: unknown }).code : undefined;
        if (typeof code === 'string') return code;
    }
    return e instanceof Error ? e.name : undefined;
}

function refusalOf(status: number, body: Record<string, unknown>, text: string): IdentityRefusal {
    return new IdentityRefusal(
        typeof body.error === 'string' ? body.error : `http_${status}`,
        status,
        typeof body.error_description === 'string' ? body.error_description : undefined,
        text,
    );
}
