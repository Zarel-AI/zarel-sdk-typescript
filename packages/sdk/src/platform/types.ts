// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// SpecKit 006, ADR-0082, Amendment 14 T119 — wire types for the /platform/*
// surface. Kept free of runtime deps (zero imports) so downstream consumers
// can import them without pulling the full client.
//
// Contract source of truth:
//   specs/006-platform-tenant-jwt-split/contracts/platform-surface.openapi.yaml

export type TenantStatus = 'active' | 'inactive';

export const PLATFORM_RESOURCE_KINDS = [
    'entities',
    'fields',
    'records',
    'flows',
    'actions',
    'state_machines',
    'external_mcp_servers',
    'api_keys',
    'schedules',
    'tenant',
    'audit_trail',
    'conversation_turns',
    'quota_max_user_turns_per_session',
    'quota_max_user_turns_per_day',
    'quota_max_total_turns_per_day',
    'quota_max_user_tokens_per_session',
    'quota_max_user_tokens_per_day',
    'quota_max_total_tokens_per_day',
    'quota_max_user_tokens_per_month',
    'quota_max_total_tokens_per_month',
    'quota_max_total_messages_per_day',
    'quota_max_total_messages_per_month',
    'quota_max_chained_actions_per_turn',
    'llm_service_tokens_per_day',
    'llm_service_tokens_per_month',
] as const;
/** A resource kind platform-api accepts a limit for (`ResourceKind` of `platform-openapi.yaml`). */
export type PlatformResourceKind = typeof PLATFORM_RESOURCE_KINDS[number];

/**
 * Engine-public-surface, decision 2 — what a client bounds of the owner envelope. The ENGINE owns the owner-bootstrap
 * template and composes the tenant's owner contract (and its role labels) from it and these bounds; a client ships no
 * contract. A provider list absent is no bound: that credential grant names no provider.
 */
export interface OwnerBounds {
    /** The LLM providers the owner's `update` on `credentials/llm_service` may name. */
    readonly llm_providers?: ReadonlyArray<string>;
    /** The embedding providers it may name. */
    readonly embedding_providers?: ReadonlyArray<string>;
    /** Whether the owner holds `update` on `events/subscriptions`. */
    readonly webhooks_enabled: boolean;
}

// ADR-0102 §6 (S3b) — owner-seed convergence (plan-change self-heal).
export interface OwnerSeedRequest {
    readonly owner_bounds: OwnerBounds;
    readonly owner_user_name: string;
}

export interface OwnerSeedResponse {
    readonly tenant_name: string;
    readonly owner_roles: ReadonlyArray<string>;
    readonly envelope: {
        readonly added: number;
        readonly removed: number;
        /** ADR-0102 S5b-a: same grant identity, different `providers` (bounds-only plan change). */
        readonly updated: number;
        readonly unchanged: number;
    };
    readonly stripped_grants: ReadonlyArray<{
        readonly role: string;
        readonly kind: 'section' | 'runtime';
        /** Section name for kind='section'; the runtime resource's path for kind='runtime'. */
        readonly target: string;
        readonly action: string;
        readonly reason: 'envelope_exceeded' | 'owner_role_protected';
    }>;
    readonly invariant: {
        readonly grant_count: number;
        readonly assigned: boolean;
    };
}

// The platform's tenant directory (GET /platform/tenants), a page at a time.
/** Every lifecycle state platform-api's directory answers, as published (`TenantLifecycleState`). */
export const TENANT_LIFECYCLE_STATES = ['active', 'suspended', 'tombstoned', 'purging', 'purge_stalled'] as const;
/** A tenant's lifecycle, as platform-api derives it. */
export type TenantLifecycleState = (typeof TENANT_LIFECYCLE_STATES)[number];

export interface TenantDirectoryEntry {
    readonly tenant_name: string;
    readonly lifecycle_state: TenantLifecycleState;
    /** ISO 8601. */
    readonly created_at: string;
    /** ISO 8601; null unless the tenant was tombstoned. */
    readonly deleted_at: string | null;
}

export interface TenantListResponse {
    readonly tenants: ReadonlyArray<TenantDirectoryEntry>;
    /** Pass it back as `cursor` for the next page; null on the last page. */
    readonly next_cursor: string | null;
}

export interface ListTenantsRequest {
    /** A previous page's `next_cursor`; absent for the first page. */
    readonly cursor?: string;
    /** At most 500; platform-api's default when absent. */
    readonly limit?: number;
}

// ADR-0102 §6 (S3b) — owner-role anti-lockout diagnostic.
export interface OwnerInvariantResponse {
    readonly owner_roles: ReadonlyArray<string>;
    readonly grant_count: number;
    readonly assigned: boolean;
    readonly healthy: boolean;
}

/** What the caller may ask of an owner invitation. */
export interface OwnerInvitationOptions {
    /** Seconds the code stays redeemable, at least 60: it shortens its purpose's lifetime, never lengthens it. */
    readonly ttlSeconds?: number;
}

// ADR-0147 phase 2b — the tenant owner's credential code was issued. It is NEVER answered: edge-custody
// delivers it to the owner's verified methods. Its purpose (an invitation, or a reset when the owner already
// has a password) is decided in the tenant's shard, and so is its expiry: the purpose's lifetime, or the
// caller's `ttlSeconds` when that is shorter.
export interface OwnerInvitationResponse {
    readonly tenant_name: string;
    readonly owner_name: string;
    readonly issued: true;
}

// A tenant set up as the platform's birth principal while it is born: the contract, shipped or read from a source, is
// published (`upsert`), then the data, if any, imported (`restore`). platform-api answers what the tenant's planes did,
// never a token. What the tenant's parent lends it is no part of a birth: a `converge` states it.
export type BirthSetupRequest =
    | ({ readonly contract: BirthSetupShippedContract; readonly source?: undefined } & BirthSetupContents)
    // The published contract of a tenant the platform reads, in place of one the caller ships.
    | ({ readonly source: BirthSetupSource; readonly contract?: undefined } & BirthSetupContents);

interface BirthSetupContents {
    /** A snapshot import's `data`, judged by the contract sent or read; absent, nothing is imported. */
    readonly data?: Readonly<Record<string, unknown>>;
}

interface BirthSetupShippedContract {
    readonly structural: string;
    readonly semantic_by_locale?: Readonly<Record<string, string>>;
}

interface BirthSetupSource {
    readonly tenant: string;
    readonly version?: number;
    /** Also copy the source's data: refused unless the source granted this tenant its data. */
    readonly data?: boolean;
}

export interface BirthSetupResponse {
    readonly tenant_name: string;
    /** The tenant and published version the contract was read at, or `null` when the caller shipped it, or none. */
    readonly source: { readonly tenant: string; readonly version: number } | null;
    /** `null` when no `data` was shipped. `errors` holds one entry per failed item (a refused role assignment, a refused record). */
    readonly import: {
        readonly item_count: number;
        readonly succeeded: number;
        readonly failed: number;
        readonly errors: readonly string[];
    } | null;
}

// What a source tenant's grant lets its grantee copy.
export type CopyScope = 'contract' | 'data';

/** A custom domain of a tenant: where it stands, and the DNS records its owner publishes. */
export interface TenantDomain {
    readonly domain: string;
    /** `active` is served; the others wait for the owner's proof, or for the certificate. */
    readonly state: 'pending_proof' | 'pending_certificate' | 'active';
    /** What the last check found in the way, or null. An `active` domain with one will stop being served unless it is solved. */
    readonly problem:
        | 'proof_missing'
        | 'proof_unreadable'
        | 'held_by_another_tenant'
        | 'not_pointed_here'
        | 'certificate_refused'
        | 'certificates_not_configured'
        | null;
    readonly records: ReadonlyArray<{ readonly type: 'TXT' | 'CNAME'; readonly name: string; readonly value: string }>;
    readonly certificate_expires_at: string | null;
    readonly created_at: string;
}

export interface TenantDomainsResponse {
    readonly tenant_name: string;
    readonly domains: readonly TenantDomain[];
}

// Whether a tenant name can be provisioned. `false` for every name the platform holds,
// without saying which kind of hold it is. Advisory: the create stays the authority.
export interface TenantNameAvailabilityResponse {
    readonly tenant_name: string;
    readonly available: boolean;
}

/**
 * ADR-0151 D5, engine-public-surface decision 1 — one of an app's first keys, asked for by name and plane (`FirstApiKey`). The
 * ENGINE mints it and answers it once (`IssuedFirstApiKey`); the caller never computes a key. Only the contract key named
 * `owner` is given the owner envelope; every other key is given no role.
 */
export interface FirstApiKey {
    /** The key's name, so its identity is `<name>@api-key`. */
    readonly name: string;
    /** The tenant plane the key serves. */
    readonly plane: 'runtime' | 'contract';
}

/** A first key as the engine answers it: asked for by `FirstApiKey`, shown once, kept nowhere but as a digest. */
export interface IssuedFirstApiKey extends FirstApiKey {
    readonly key: string;
}

/** A platform API key the installation's administrator issued a tenant that creates tenants: shown once. */
export interface IssuedPlatformKey {
    readonly tenant_name: string;
    readonly name: string;
    readonly key: string;
}

export interface CreateTenantRequest {
    readonly tenant_name: string;
    // ADR-0102 §4: platform-api composes the owner-bootstrap contract from its own template and `owner_bounds`, parses +
    // scope-validates + seeds its roles/policies as PLATFORM_API_USER and assigns `owner_user_name` to them — all in this
    // one call. Required: a tenant seeded without an assigned owner is a lockout (no role → no access, and there is no
    // later-assignment path), so the caller must always supply both.
    readonly owner_bounds: OwnerBounds;
    readonly owner_user_name: string;
    // ADR-0148 D8: the owner's subject at the installation's upstream identity provider, when
    // known — the shard links the owner to it at birth. Opaque, never an address.
    readonly owner_installation_subject?: string;
    // ADR-0151 D5: the app's first keys, each by name and plane. The engine mints them and answers each once; its
    // owner seed writes their rows and gives `owner@api-key` alone the owner envelope's roles.
    readonly first_api_keys?: ReadonlyArray<FirstApiKey>;
}

export interface CreateTenantResponse {
    // ADR-0102: create-tenant returns only the tenant name. No bootstrap token
    // is minted; tenant/contract credentials are issued on demand via the
    // token-mint ops.
    readonly tenant_name: string;
    /** The first keys the create asked for, minted by the engine and answered once. */
    readonly first_api_keys?: ReadonlyArray<IssuedFirstApiKey>;
}

export interface SetTenantStatusResponse {
    readonly tenant_name: string;
    readonly status: TenantStatus;
}

/**
 * The error envelope platform-api answers (`ErrorResponse` in `platform-openapi.yaml`): one object
 * under `error`. It was a flat `{ error: string, detail? }` here after the server had moved to the
 * object form, so no error this client raised ever carried the server's `code`. A 409's
 * `code` names its refusal; the 401/404/422 ones are constant per status. The envelope also carries
 * the request's id, which this client does not read and so does not type.
 */
export interface PlatformErrorBody {
    readonly error: {
        readonly type: string;
        readonly code: string;
        readonly message: string;
    };
}

// SpecKit 009 / ADR-0086 — generic resource-limits primitive. Keys speak runtime vocabulary; this SDK has no
// notion of "Plan" or "client" (ADR-0001 §6). `resource_kind` is the published `ResourceKind` of
// `platform-openapi.yaml`: a client names its kinds from `PLATFORM_RESOURCE_KINDS` and keeps only its own
// map from what it sells to those kinds. platform-api stays the authority and refuses a kind it does not know.

export interface SetResourceLimitRequest {
    /** Maximum count. `null` = unlimited; `0` = feature disabled. Omit for a retention-only write. */
    readonly max_count?: number | null;
    /** §14.6 Spec 3: days-after-tombstone hard-delete window. `null`/omitted = retain indefinitely. */
    readonly retention_days?: number | null;
    /**
     * On `audit_trail` only, and required there: a `baseline` period, an `override`, which a baseline's
     * write never moves until it is released, or a `release` of the override in force, sent with no
     * `retention_days`: the plan's latest baseline answers after it. A release with no override
     * in force is refused, `409 no-override-in-force`.
     */
    readonly period_source?: 'baseline' | 'override' | 'release';
    /**
     * On `llm_service_tokens_per_day` / `_month` only, and required there, with `model`: the name of the tenant's LLM
     * service the row limits. A limit set for another model than the one the service runs reads as zero.
     */
    readonly subject?: string;
    /** The model the limit is set for; given with `subject`. */
    readonly model?: string;
}

export interface ResourceLimitResponse {
    readonly tenant_name: string;
    readonly resource_kind: string;
    readonly max_count: number | null;
    readonly retention_days: number | null;
    /** On `audit_trail` only: where the period in force came from. `null`: the default, no baseline was ever stored. */
    readonly period_source?: 'baseline' | 'override' | null;
    /** On an LLM service kind only: the service the row limits, and the model it was set for. */
    readonly subject?: string;
    readonly model?: string;
}

// ADR-0100 #4 — operator replay of a dead-lettered background job.

export interface ReplayJobRequest {
    /** Opaque dead-letter job handle: `<job_type>.dlq::<uuid>`. */
    readonly job_id: string;
}

export interface ReplayJobResponse {
    readonly job_id: string;
    /** New handle on the origin queue the job was re-enqueued onto. */
    readonly requeued_as: string;
}

/**
 * An LLM service a tenant is lent by the tenant that created it: the lender declares a service of this name and
 * provider itself, and the tenant uses it with the lender's own credential, which nothing here carries.
 */
export interface LentLlmService {
    readonly name: string;
    readonly provider: string;
    readonly model: string;
    readonly priority: number;
    /** The tenant's roles granted `use` on the service. */
    readonly use_roles: readonly string[];
}

/**
 * What a `converge` states of a tenant, applied whole in one transaction or not at all: its limits, its owner's bounds and
 * EVERY service it is lent. A loan it does not name is withdrawn, so a tenant lent nothing is sent `[]`. One whose name the
 * tenant declares itself, or whose lender holds no credential for it yet, is left out, with the limits stated for it, and
 * the rest applies. A loan left out for want of its lender's credential is made when the credential is written, by the
 * platform stating this converge again: no caller converges again.
 */
export interface ConvergePayload {
    readonly generation: number;
    readonly resource_limits: ReadonlyArray<Readonly<Record<string, unknown>>>;
    readonly owner_bounds: OwnerBounds;
    /** The owner the bounds are written for: the tenant's owner in force when absent. */
    readonly owner_user_name?: string;
    readonly lent_llm_services: readonly LentLlmService[];
}

/**
 * ADR-0128 — durable tenant-lifecycle intake. The gateway posts the composed
 * op + payload; platform-api commits the write-ahead authority row and nudges the
 * drain, returning 202 (the drain executes it asynchronously).
 */
export interface LifecycleIntakeRequest {
    readonly tenant_name: string;
    readonly op: 'provision' | 'soft_delete' | 'converge';
    /** Op-specific: provision = {owner_bounds, owner_user_name, owner_installation_subject?, first_api_keys?: FirstApiKey[], resource_limits}; soft_delete = {}; converge = {@link ConvergePayload}. */
    readonly payload: Record<string, unknown>;
}

export interface LifecycleIntakeResponse {
    readonly intake_id: string;
    /** The first keys a provision asked for, minted at acceptance and answered once; absent for a re-post of an accepted provision. */
    readonly first_api_keys?: ReadonlyArray<IssuedFirstApiKey>;
}
