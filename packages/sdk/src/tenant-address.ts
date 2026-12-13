// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Where a tenant's planes ARE, from the installation's base domain: the addresses a client dials.
 *
 * Free of the environment on purpose. A client states the installation it talks to in `TenantAddressing` and
 * these functions read nothing else — no `process.env`, no default domain: which installation a call goes to
 * is the caller's to say. The protocol (`https`) and the API prefix (`/v1`) default to what every installation
 * serves. The services derive the same addresses through their own copy of this file's rules, which read their
 * deployment's environment; a tenant's NAME is judged by `tenantNameOrThrow` in both, so a value that is no name
 * reshapes no host.
 */
import { tenantNameOrThrow } from './tenant-host';

/** The installation a client addresses. */
export interface TenantAddressing {
    /** The installation's base domain, e.g. `zarel.ai`. A leading `.` and trailing `/` are ignored. */
    readonly baseDomain: string;
    /** `'https'` unless stated. */
    readonly protocol?: 'http' | 'https';
    /** The mount path every plane's API is served under; `'/v1'` unless stated, `''` or `'/'` for none. */
    readonly apiPathPrefix?: string;
}

const DEFAULT_PROTOCOL = 'https';
const DEFAULT_API_PATH_PREFIX = '/v1';
const ADMIN_ZONE = 'admin';
const IDENTITY_ZONE = 'id';

function escapeForRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The base domain, as the hosts below carry it. */
export function getBaseDomain(addressing: TenantAddressing): string {
    return addressing.baseDomain.replace(/^\./, '').replace(/\/+$/, '');
}

/** The API mount path with a leading `/` and no trailing one (`''` for none). */
export function getApiPathPrefix(addressing: TenantAddressing): string {
    const raw = addressing.apiPathPrefix ?? DEFAULT_API_PATH_PREFIX;
    if (raw === '' || raw === '/') return '';
    return (raw.startsWith('/') ? raw : `/${raw}`).replace(/\/+$/, '');
}

function protocolOf(addressing: TenantAddressing): string {
    return addressing.protocol ?? DEFAULT_PROTOCOL;
}

/** `${protocol}://${subdomain}.${base}`, with no path. */
export function buildSubdomainOrigin(subdomain: string, addressing: TenantAddressing): string {
    return `${protocolOf(addressing)}://${subdomain}.${getBaseDomain(addressing)}`;
}

/** A tenant's runtime-plane host root (its Desk): `${protocol}://${tenant}.${base}`. */
export function buildTenantSubdomainOrigin(tenantName: string, addressing: TenantAddressing): string {
    return buildSubdomainOrigin(tenantNameOrThrow(tenantName), addressing);
}

/** A tenant's runtime-plane API base URL: its host root plus the API prefix. */
export function buildRuntimeApiBaseUrl(tenantName: string, addressing: TenantAddressing): string {
    return `${buildTenantSubdomainOrigin(tenantName, addressing)}${getApiPathPrefix(addressing)}`;
}

/** A tenant's admin host root (its Dashboard): `${protocol}://${tenant}.admin.${base}`. */
export function buildTenantAdminOrigin(tenantName: string, addressing: TenantAddressing): string {
    return buildSubdomainOrigin(`${tenantNameOrThrow(tenantName)}.${ADMIN_ZONE}`, addressing);
}

/** A tenant's contract-plane API base URL: its admin host root plus the API prefix. */
export function buildContractApiBaseUrl(tenantName: string, addressing: TenantAddressing): string {
    return `${buildTenantAdminOrigin(tenantName, addressing)}${getApiPathPrefix(addressing)}`;
}

/** A tenant's identity provider, its OpenID Connect issuer: `${protocol}://${tenant}.id.${base}`. */
export function buildTenantIdentityOrigin(tenantName: string, addressing: TenantAddressing): string {
    return buildSubdomainOrigin(`${tenantNameOrThrow(tenantName)}.${IDENTITY_ZONE}`, addressing);
}

/**
 * Matches "any single-label subdomain of the base domain over the protocol". An explicit `:PORT` is allowed
 * only for local-development domains (`*.local`, `localhost`): a production domain admits none, so the
 * pattern never widens a CORS surface beyond the standard HTTPS port.
 */
export function buildSubdomainOriginPattern(addressing: TenantAddressing): RegExp {
    const baseDomain = getBaseDomain(addressing);
    const portSuffix = baseDomain.endsWith('.local') || baseDomain === 'localhost' ? '(:\\d+)?' : '';
    return new RegExp(`^${escapeForRegex(protocolOf(addressing))}://[a-z0-9_-]+\\.${escapeForRegex(baseDomain)}${portSuffix}$`);
}
