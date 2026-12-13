// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { DEFAULT_TIMEOUT_MS, FetchClient } from './_internal/fetch-client';
import { apiKeyCredential, type ApiKeyPlane } from './_internal/api-key-exchange';
import { renewingToken, type RenewingToken } from './_internal/renewing-token';
import { ZarelError } from './errors';
import { adminHostOf, tenantNameOrThrow } from './tenant-host';
import type { FetchClientOptions, TokenInput } from './_internal/fetch-client';
import type { Interceptors } from './_internal/interceptors';
import { RUNTIME_OPERATIONS, CONTRACT_OPERATIONS, PLATFORM_OPERATIONS } from './generated/unwrap-map';
import { RuntimeNamespace } from './runtime';
import { ContractNamespace } from './contract';
import { PlatformNamespace } from './platform';

// ── Public configuration ────────────────────────────────────────────────

// The Zarel API is served under a `/v1/` prefix on each host
// (`https://{tenant}.zarel.ai/v1/`, or `https://api.zarel.ai/v1/` for the
// alias host). The rest of a tenant host serves other things, so only paths
// under `/v1/` reach the API — which is why the default base URL carries the
// prefix.
const DEFAULT_BASE_URL = 'https://api.zarel.ai/v1';

/**
 * The contract host is the same tenant's admin host (`adminHostOf`). Returns
 * `undefined` when the runtime host's first label names no tenant (e.g. `http://localhost:3001/v1`).
 */
function deriveContractFromRuntime(runtimeBaseUrl: string): string | undefined {
    try {
        const u = new URL(runtimeBaseUrl);
        const adminHost = adminHostOf(u.host);
        if (adminHost === null) return undefined;
        return `${u.protocol}//${adminHost}${u.pathname}${u.search}`;
    } catch {
        return undefined;
    }
}

export interface ZarelOptions {
    /**
     * Tenant name. When set and `runtimeBaseUrl` / `contractBaseUrl` are
     * not provided, hosts are derived as
     * `https://{tenant}.zarel.ai/v1` (runtime) and
     * `https://{tenant}.admin.zarel.ai/v1` (contract). The name is the first
     * label of its hosts, as it stands.
     */
    tenant?: string;

    /**
     * Credential for the runtime plane (`token_class: runtime`). Accepts a
     * static string OR a provider `() => string | Promise<string>` resolved
     * before each request. Required for any `client.runtime.*` call unless
     * `transportManaged` is set; when absent and not transport-managed, runtime
     * methods throw `ZarelAuthError({ code: 'runtime_token_missing' })` before
     * any network I/O.
     */
    runtimeToken?: TokenInput;

    /**
     * Credential for the contract plane (`token_class: contract`). String or
     * provider, same semantics as `runtimeToken`. When absent and not
     * transport-managed, contract methods throw
     * `ZarelAuthError({ code: 'contract_token_missing' })` before any network I/O.
     */
    contractToken?: TokenInput;

    /**
     * A runtime API key (`zrl_sk_…`) in place of `runtimeToken`, for a server or a pipeline with no
     * person signed in. The SDK exchanges it for a runtime token at
     * `POST {runtimeBaseUrl}/auth/api-key` on the first runtime request, reuses that token until
     * shortly before it expires, exchanges again then, and on a 401 from the runtime plane
     * exchanges once more and retries the request ONCE. The key is sent to the exchange and nowhere
     * else. Exclusive with `runtimeToken` and with `transportManaged`.
     */
    runtimeApiKey?: string;

    /**
     * A contract API key (`zrl_ck_…`) in place of `contractToken`, exchanged at
     * `POST {contractBaseUrl}/auth/api-key` — the admin host decides the contract plane — with the
     * same reuse, renewal and one retry as `runtimeApiKey`. Exclusive with `contractToken` and with
     * `transportManaged`.
     */
    contractApiKey?: string;

    /**
     * Credential for the MCP server (`client.runtime.mcp`), a resource of its own on the runtime
     * host (`{runtime origin}/v1/runtime/mcp`) whose tokens carry their own audience: a runtime
     * token is refused there, and an MCP token everywhere else. String or provider, as
     * `runtimeToken`. When absent and not transport-managed, `runtime.mcp` throws
     * `ZarelAuthError({ code: 'mcp_token_missing' })` before any network I/O.
     */
    mcpToken?: TokenInput;

    /**
     * Credential for the platform plane (`client.platform`, the tenant API): an operator's token, or
     * any token the caller renews itself. String or provider, as `runtimeToken`. When absent (and no
     * `platformApiKey`) and not transport-managed, `client.platform.*` throws
     * `ZarelAuthError({ code: 'platform_token_missing' })` before any network I/O.
     */
    platformToken?: TokenInput;

    /**
     * A platform API key (`zrl_pk_…`) in place of `platformToken`, for a client of the tenant API that is
     * not a person. The SDK exchanges it at `POST {platformIdentityOrigin}/auth/api-key` — the identity
     * host of the tenant that holds the key — with the same reuse, renewal and one retry as
     * `runtimeApiKey`. Needs `platformIdentityOrigin`; exclusive with `platformToken` and with
     * `transportManaged`.
     */
    platformApiKey?: string;

    /** The origin of the identity host a platform key is exchanged on (`https://{tenant}.id.zarel.ai`). */
    platformIdentityOrigin?: string;

    /**
     * The base URL of platform-api's public listener (`https://platform.zarel.ai/v1`). It belongs to
     * the installation, not to a tenant, so nothing derives it: a client that uses `client.platform`
     * passes it.
     */
    platformBaseUrl?: string;

    /**
     * Transport-managed (no-token) mode for BOTH planes: a credential-injecting
     * transport (e.g. a backend proxy that holds the user's session) sets `Authorization` server-side,
     * so the SDK omits the header and skips the token-presence guard. Opt-in —
     * direct consumers keep the token-required guard.
     */
    transportManaged?: boolean;

    /**
     * Override the derived runtime baseUrl
     * (default: `https://{tenant}.zarel.ai/v1`).
     */
    runtimeBaseUrl?: string;

    /**
     * Override the derived contract baseUrl
     * (default: `https://{tenant}.admin.zarel.ai/v1`).
     */
    contractBaseUrl?: string;

    /** Request timeout in milliseconds (default: 30000). Applied to both planes. */
    timeout?: number;
    /** Maximum number of retries on 5xx / network errors (default: 3). Applied to both planes. */
    maxRetries?: number;
    /** Base retry delay in milliseconds (default: 500). Applied to both planes. */
    retryDelay?: number;
    /** Custom fetch implementation. Applied to both planes. */
    fetch?: typeof globalThis.fetch;
    /**
     * Opt-in API version. When set, every request carries
     * `X-Zarel-Api-Version: <value>`. Applied to both planes. Forward-looking —
     * no backend reads it today; unset ⇒ header omitted.
     */
    apiVersion?: string;
    /**
     * Opt-in per-attempt request/response/error interceptors. Applied to
     * both planes. `onRequest` may mutate outgoing headers (throw aborts);
     * `onResponse`/`onError` are read-only observers (throw swallowed).
     */
    interceptors?: Interceptors;
}

/**
 * The runtime-plane base URL a client built from `options` talks to: `runtimeBaseUrl` when given,
 * else the tenant's host, else the default. Exported so a caller that derives something else from
 * the runtime host — the CLI, its tenant's identity provider — derives it from the same URL the
 * client calls.
 */
export function runtimeBaseUrlOf(options: Pick<ZarelOptions, 'runtimeBaseUrl' | 'tenant'>): string {
    return options.runtimeBaseUrl
        ?? (options.tenant ? `https://${tenantNameOrThrow(options.tenant)}.zarel.ai/v1` : DEFAULT_BASE_URL);
}


/**
 * Refuse options that name two credentials for one plane, or an API key the SDK could never send.
 * Thrown at construction: a client that silently preferred one would hide which credential a
 * request ran as. The message names the options, never their values.
 */
function refuseConflictingCredentials(options: ZarelOptions): void {
    if (options.runtimeApiKey !== undefined && options.runtimeToken !== undefined) {
        throw new ZarelError('runtimeApiKey and runtimeToken are exclusive: pass one credential for the plane');
    }
    if (options.contractApiKey !== undefined && options.contractToken !== undefined) {
        throw new ZarelError('contractApiKey and contractToken are exclusive: pass one credential for the plane');
    }
    if (options.platformApiKey !== undefined && options.platformToken !== undefined) {
        throw new ZarelError('platformApiKey and platformToken are exclusive: pass one credential for the plane');
    }
    if (options.platformApiKey !== undefined && options.platformIdentityOrigin === undefined) {
        throw new ZarelError('platformApiKey needs platformIdentityOrigin: the identity host of the tenant that holds the key');
    }
    if (options.transportManaged === true && (options.runtimeApiKey !== undefined || options.contractApiKey !== undefined || options.platformApiKey !== undefined)) {
        throw new ZarelError('an API key and transportManaged are exclusive: a transport-managed client sends no credential');
    }
}

// ── Zarel SDK Client ────────────────────────────────────────────────────

export class Zarel {
    readonly runtime: RuntimeNamespace;
    readonly contract: ContractNamespace;
    readonly platform: PlatformNamespace;

    /**
     * A client for a reader with no account: its runtime credential is the tenant's anonymous
     * session (`GET /auth/anonymous`), opened on the first request and renewed before it expires.
     * It holds `public`, so it reads what the tenant's contract grants to `public` — the published
     * chain heads (`runtime.audit.checkpoints`) and the coverage ratio (`runtime.audit.coverage`) where
     * the tenant publishes them. It carries no contract credential.
     *
     * A session the server refuses (`401`, say revoked before it expired) is dropped: that request
     * fails with `ZarelAuthError`, and the next one opens a new session.
     */
    static anonymous(options: Omit<ZarelOptions, 'runtimeToken' | 'contractToken' | 'runtimeApiKey' | 'contractApiKey' | 'mcpToken' | 'platformToken' | 'platformApiKey'>): Zarel {
        const opener = new Zarel(options);
        const runtimeOrigin = runtimeBaseUrlOf(options);
        // One session opened at a time, however many requests wait on it.
        const session = renewingToken(() => opener.runtime.session.anonymous());
        const interceptors: Interceptors = {
            ...options.interceptors,
            onResponse: async (ctx) => {
                // Only this client's runtime plane carries the session; the session route itself
                // carries no credential, so a 401 here is the session being refused.
                if (ctx.status === 401 && ctx.url.startsWith(runtimeOrigin)) session.invalidate();
                await options.interceptors?.onResponse?.(ctx);
            },
        };
        return new Zarel({ ...options, interceptors, runtimeToken: session.token });
    }

    private readonly _runtimeClient: FetchClient;
    private readonly _contractClient: FetchClient;

    constructor(options: ZarelOptions) {
        refuseConflictingCredentials(options);

        // ── Resolve runtime base URL ──────────────────────────────────
        const runtimeBaseUrl = runtimeBaseUrlOf(options);

        const contractBaseUrl = options.contractBaseUrl
            ?? (options.tenant
                ? `https://${tenantNameOrThrow(options.tenant)}.admin.zarel.ai/v1`
                : undefined)
            ?? deriveContractFromRuntime(runtimeBaseUrl)
            ?? runtimeBaseUrl;

        const sharedOpts = {
            ...(options.timeout !== undefined ? { timeout: options.timeout } : {}),
            ...(options.maxRetries !== undefined ? { maxRetries: options.maxRetries } : {}),
            ...(options.retryDelay !== undefined ? { retryDelay: options.retryDelay } : {}),
            ...(options.fetch !== undefined ? { fetch: options.fetch } : {}),
            ...(options.apiVersion !== undefined ? { apiVersion: options.apiVersion } : {}),
            ...(options.interceptors !== undefined ? { interceptors: options.interceptors } : {}),
        };

        const transportManaged = options.transportManaged ?? false;
        const fetchFn = options.fetch ?? globalThis.fetch.bind(globalThis);
        const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
        const exchanged = (plane: ApiKeyPlane, baseUrl: string, apiKey: string | undefined): RenewingToken | undefined =>
            (apiKey === undefined ? undefined : apiKeyCredential({ baseUrl, plane, apiKey, fetch: fetchFn, timeout }));
        const runtimeKey = exchanged('runtime', runtimeBaseUrl, options.runtimeApiKey);
        const contractKey = exchanged('contract', contractBaseUrl, options.contractApiKey);

        const platformKey = exchanged('platform', options.platformIdentityOrigin ?? '', options.platformApiKey);

        const runtimeClientOptions: FetchClientOptions = {
            baseUrl: runtimeBaseUrl,
            token: runtimeKey?.token ?? options.runtimeToken ?? '',
            requireTokenCode: 'runtime_token_missing',
            transportManaged,
            operations: RUNTIME_OPERATIONS,
            ...(runtimeKey !== undefined ? { invalidateToken: runtimeKey.invalidate } : {}),
            ...sharedOpts,
        };
        const contractClientOptions: FetchClientOptions = {
            baseUrl: contractBaseUrl,
            token: contractKey?.token ?? options.contractToken ?? '',
            requireTokenCode: 'contract_token_missing',
            transportManaged,
            operations: CONTRACT_OPERATIONS,
            ...(contractKey !== undefined ? { invalidateToken: contractKey.invalidate } : {}),
            ...sharedOpts,
        };
        // The tenant API is on platform-api's public listener, which no tenant owns: its base URL is given.
        const platformClientOptions: FetchClientOptions = {
            baseUrl: options.platformBaseUrl ?? '',
            token: platformKey?.token ?? options.platformToken ?? '',
            requireTokenCode: 'platform_token_missing',
            transportManaged,
            operations: PLATFORM_OPERATIONS,
            ...(platformKey !== undefined ? { invalidateToken: platformKey.invalidate } : {}),
            ...sharedOpts,
        };
        // The MCP server is on the runtime host and is a resource of its own: the runtime base URL,
        // its own token.
        const mcpClientOptions: FetchClientOptions = {
            baseUrl: runtimeBaseUrl,
            token: options.mcpToken ?? '',
            requireTokenCode: 'mcp_token_missing',
            transportManaged,
            operations: RUNTIME_OPERATIONS,
            ...sharedOpts,
        };

        this._runtimeClient = new FetchClient(runtimeClientOptions);
        this._contractClient = new FetchClient(contractClientOptions);

        this.runtime = new RuntimeNamespace(this._runtimeClient, new FetchClient(mcpClientOptions));
        this.contract = new ContractNamespace(this._contractClient);
        this.platform = new PlatformNamespace(new FetchClient(platformClientOptions));
    }
}
