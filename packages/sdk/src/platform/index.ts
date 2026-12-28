// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// Platform plane namespace — the tenant API (engine-public-surface, decision 1).
//
// Every method targets platform-api's PUBLIC listener (`https://platform.<base>/v1`) under a platform
// credential: an operator's token (a person's roles), or a platform API key exchanged for a token on
// its tenant's identity host (a client that is not a person, scoped to the tenants its tenant created).
// The wire is `openapi/packages/openapi/documents/platform-openapi.yaml`; each call names its `operationId`, which the generated
// map (`PLATFORM_OPERATIONS`) resolves.
//
// Plane token guard: the FetchClient bound to this namespace has `requireTokenCode:
// 'platform_token_missing'`, so every call throws ZarelAuthError before network I/O when the client
// holds no platform credential.

import type { FetchClient } from '../_internal/fetch-client';
import type {
    BirthSetupRequest,
    BirthSetupResponse,
    CopyScope,
    CreateTenantRequest,
    CreateTenantResponse,
    IssuedPlatformKey,
    LifecycleIntakeRequest,
    LifecycleIntakeResponse,
    ListTenantsRequest,
    OwnerInvariantResponse,
    OwnerInvitationOptions,
    OwnerInvitationResponse,
    OwnerSeedRequest,
    OwnerSeedResponse,
    PlatformResourceKind,
    ReplayJobResponse,
    ResourceLimitResponse,
    SetResourceLimitRequest,
    SetTenantStatusResponse,
    TenantDomain,
    TenantDomainsResponse,
    TenantListResponse,
    TenantNameAvailabilityResponse,
    TenantStatus,
} from './types';

const tenantPath = (tenantName: string): string => `/platform/tenants/${encodeURIComponent(tenantName)}`;
const copyGrantPath = (source: string, grantee: string, scope: CopyScope): string =>
    `${tenantPath(source)}/copy-grants/${encodeURIComponent(grantee)}/${scope}`;
const domainPath = (tenantName: string, domain: string): string => `${tenantPath(tenantName)}/domains/${encodeURIComponent(domain)}`;

/** `client.platform.tenants` — a tenant's lifecycle. */
export class PlatformTenantsResource {
    constructor(private readonly client: FetchClient) {}

    /** A page of the platform's tenant directory, by name, tombstones included. */
    async list(request: ListTenantsRequest = {}): Promise<TenantListResponse> {
        return await this.client.get('/platform/tenants', { cursor: request.cursor, limit: request.limit }, { operationId: 'platformListTenants' });
    }

    /** Create a tenant. The answer carries each first API key the request asked for, once. */
    async create(request: CreateTenantRequest): Promise<CreateTenantResponse> {
        return await this.client.post('/platform/tenants', request, { operationId: 'platformCreateTenant' });
    }

    async setStatus(tenantName: string, status: TenantStatus): Promise<SetTenantStatusResponse> {
        return await this.client.patch(`${tenantPath(tenantName)}/status`, { status }, { operationId: 'platformSetTenantStatus' });
    }

    /** Set the tenant up as the platform's birth principal while it is born: publish the contract, then import the data. */
    async birthSetup(tenantName: string, body: BirthSetupRequest): Promise<BirthSetupResponse> {
        return await this.client.post(`${tenantPath(tenantName)}/birth-setup`, body, { operationId: 'platformBirthSetup' });
    }

    /** The source tenant's explicit grant that `grantee` may copy its contract or its data. Idempotent. */
    async grantCopy(source: string, grantee: string, scope: CopyScope): Promise<void> {
        await this.client.put(copyGrantPath(source, grantee, scope), undefined, { operationId: 'platformGrantCopy' });
    }

    async revokeCopy(source: string, grantee: string, scope: CopyScope): Promise<void> {
        await this.client.del(copyGrantPath(source, grantee, scope), { operationId: 'platformRevokeCopy' });
    }

    /** The tenant's custom domains: where each stands, and the DNS records its owner publishes. */
    async listDomains(tenantName: string): Promise<TenantDomainsResponse> {
        return await this.client.get(`${tenantPath(tenantName)}/domains`, undefined, { operationId: 'platformListTenantDomains' });
    }

    /** Claim a custom domain for the tenant. It is served once its owner publishes the records the answer carries. Idempotent. */
    async addDomain(tenantName: string, domain: string): Promise<TenantDomain> {
        return await this.client.put(domainPath(tenantName, domain), undefined, { operationId: 'platformAddTenantDomain' });
    }

    /** Stop serving the tenant at a custom domain. Idempotent. */
    async removeDomain(tenantName: string, domain: string): Promise<void> {
        await this.client.del(domainPath(tenantName, domain), { operationId: 'platformRemoveTenantDomain' });
    }

    /** End the tenant's birth window now, once its setup is done. Idempotent. */
    async endBirth(tenantName: string): Promise<void> {
        await this.client.post(`${tenantPath(tenantName)}/birth-end`, undefined, { operationId: 'platformBirthEnd' });
    }

    /** Converge the owner role to a new envelope (plan-change self-heal); strips over-budget tenant grants. */
    async ownerSeed(tenantName: string, body: OwnerSeedRequest): Promise<OwnerSeedResponse> {
        return await this.client.post(`${tenantPath(tenantName)}/owner-seed`, body, { operationId: 'platformOwnerSeed' });
    }

    /** The anti-lockout diagnostic. */
    async ownerInvariant(tenantName: string): Promise<OwnerInvariantResponse> {
        return await this.client.get(`${tenantPath(tenantName)}/owner-invariant`, undefined, { operationId: 'platformOwnerInvariant' });
    }

    /** Issue the owner's credential code (an invitation, or a reset); answered once. `ttlSeconds` shortens the code's lifetime, never lengthens it. */
    async issueOwnerInvitation(tenantName: string, ownerName: string, options?: OwnerInvitationOptions): Promise<OwnerInvitationResponse> {
        return await this.client.post(
            `${tenantPath(tenantName)}/owner-invitation`,
            { owner_name: ownerName, ...(options?.ttlSeconds !== undefined ? { ttl_seconds: options.ttlSeconds } : {}) },
            { operationId: 'platformIssueOwnerInvitation' },
        );
    }

    /** Issue the tenant its platform API key, answered once. */
    async issuePlatformKey(tenantName: string, keyName: string): Promise<IssuedPlatformKey> {
        return await this.client.post(`${tenantPath(tenantName)}/platform-keys`, { name: keyName }, { operationId: 'platformIssuePlatformKey' });
    }

    /** Soft-delete a tenant (revoke signer + tombstone). Idempotent: an absent or already-deleted tenant resolves. */
    async delete(tenantName: string): Promise<void> {
        await this.client.del(tenantPath(tenantName), { operationId: 'platformDeleteTenant' });
    }

    /** Whether the name can be provisioned. Advisory: `create` stays the authority. */
    async availability(tenantName: string): Promise<TenantNameAvailabilityResponse> {
        return await this.client.get(`${tenantPath(tenantName)}/availability`, undefined, { operationId: 'platformTenantNameAvailability' });
    }
}

/** `client.platform.resourceLimits` — the generic resource-limits primitive, keyed by `(tenant_name, resource_kind)`. */
export class PlatformResourceLimitsResource {
    constructor(private readonly client: FetchClient) {}

    /** `resourceKind` is one of the published `PLATFORM_RESOURCE_KINDS`; platform-api is the authority on the valid set. */
    async set(tenantName: string, resourceKind: PlatformResourceKind, limit: SetResourceLimitRequest): Promise<ResourceLimitResponse> {
        return await this.client.put(
            `${tenantPath(tenantName)}/resource-limits/${encodeURIComponent(resourceKind)}`,
            limit,
            { operationId: 'platformSetResourceLimit' },
        );
    }
}

/** `client.platform.jobs` — operator replay of a dead-lettered background job onto its origin queue. */
export class PlatformJobsResource {
    constructor(private readonly client: FetchClient) {}

    /** `jobId` is the opaque DLQ handle (`<job_type>.dlq::<uuid>`). */
    async replay(jobId: string): Promise<ReplayJobResponse> {
        return await this.client.post('/platform/jobs/replay', { job_id: jobId }, { operationId: 'platformReplayJob' });
    }
}

/** `client.platform.lifecycle` — the durable tenant-lifecycle intake (provision / soft_delete / converge); answers 202. */
export class PlatformLifecycleResource {
    constructor(private readonly client: FetchClient) {}

    async intake(request: LifecycleIntakeRequest): Promise<LifecycleIntakeResponse> {
        return await this.client.post('/platform/lifecycle-intake', request, { operationId: 'platformLifecycleIntake' });
    }
}

export class PlatformNamespace {
    readonly tenants: PlatformTenantsResource;
    readonly resourceLimits: PlatformResourceLimitsResource;
    readonly jobs: PlatformJobsResource;
    readonly lifecycle: PlatformLifecycleResource;

    constructor(client: FetchClient) {
        this.tenants = new PlatformTenantsResource(client);
        this.resourceLimits = new PlatformResourceLimitsResource(client);
        this.jobs = new PlatformJobsResource(client);
        this.lifecycle = new PlatformLifecycleResource(client);
    }
}

/**
 * What `client.platform` offers, as a structural type: a consumer that takes the tenant API as a dependency
 * (and a test that stands in for it) names this, never the class, whose resources hold a transport.
 */
export type PlatformApi = {
    readonly [Resource in keyof PlatformNamespace]: { readonly [Method in keyof PlatformNamespace[Resource]]: PlatformNamespace[Resource][Method] };
};
