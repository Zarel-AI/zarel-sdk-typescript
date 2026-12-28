// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * A tenant's HOSTS: `{tenant}.<base>` (its runtime plane and Desk), `{tenant}.admin.<base>` (its
 * contract plane and Dashboard) and `{tenant}.id.<base>` (its identity provider). `admin` and `id`
 * are the tenant's ZONES: the second label of a zone host, never a label of its own.
 *
 * A tenant's name IS the first label of each of these hosts, and nothing translates it. (A tenant may also
 * be served at a domain of its own: nginx hands its requests on under the first of these hosts, so no
 * code reads a tenant from such a name.) So the
 * name's FORM is a DNS label's (RFC 1123): it starts with a letter, ends with a letter or digit, and
 * carries single `-` between its words, never `--` and never `_`. A `_` is refused because a browser
 * drops a CSP host-source that carries one — measured in Chromium and Firefox, which ignored the
 * Dashboard's `connect-src` toward such a host, and no error named it.
 *
 * The services and the clients carry this same text, byte for byte, so a client and a service never
 * disagree on where a tenant is: every host is built and read through these functions.
 */

/** A tenant name, which is a valid DNS label. Provisioning also bounds its length. */
export const TENANT_NAME_FORM = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** The name about to be written into a host. Throws for anything that is not a tenant name, so no value can reshape a host. */
export function tenantNameOrThrow(value: string): string {
    if (!TENANT_NAME_FORM.test(value)) {
        throw new Error(`${JSON.stringify(value)} is not a tenant name, so it names no host`);
    }
    return value;
}

/** The name a host's first label, or anything else that carries one, states; `null` when it states none. */
export function tenantNameOrNull(value: string): string | null {
    return TENANT_NAME_FORM.test(value) ? value : null;
}

/** The second label of a zone host: the contract plane's and the identity provider's. */
const ZONES: readonly string[] = ['admin', 'id'];

/**
 * The same tenant's runtime host for a runtime host or a zone host (`{tenant}.<rest>`,
 * `{tenant}.admin.<rest>`, `{tenant}.id.<rest>` → `{tenant}.<rest>`), or `null` when the first label
 * names no tenant or nothing follows it.
 */
function tenantRuntimeHost(host: string): string | null {
    const [label, second, ...rest] = host.split('.');
    if (label === undefined || second === undefined || tenantNameOrNull(label) === null) return null;
    if (!ZONES.includes(second)) return host;
    return rest.length === 0 ? null : [label, ...rest].join('.');
}

/** The tenant's host in `zone`, from its runtime host. */
function inZone(runtimeHost: string, zone: string): string {
    const dot = runtimeHost.indexOf('.');
    return `${runtimeHost.slice(0, dot)}.${zone}${runtimeHost.slice(dot)}`;
}

/**
 * The same tenant's admin host for a runtime host (`{tenant}.<rest>` → `{tenant}.admin.<rest>`), or
 * `null` when the host's first label names no tenant, or the host is itself a zone host.
 */
export function adminHostOf(runtimeHost: string): string | null {
    const runtime = tenantRuntimeHost(runtimeHost);
    return runtime === null || runtime !== runtimeHost ? null : inZone(runtime, 'admin');
}

/**
 * The same tenant's runtime host for a zone host (`{tenant}.admin.<rest>` or `{tenant}.id.<rest>` →
 * `{tenant}.<rest>`), or `null` when the host is not a tenant's zone host.
 */
export function runtimeHostOf(zoneHost: string): string | null {
    const runtime = tenantRuntimeHost(zoneHost);
    return runtime === null || runtime === zoneHost ? null : runtime;
}

/**
 * The same tenant's identity-provider host for its runtime host or its admin host
 * (→ `{tenant}.id.<rest>`), or `null` when the host names no tenant or is already the identity host.
 */
export function identityHostOf(host: string): string | null {
    const [, second] = host.split('.');
    if (second === 'id') return null;
    const runtime = tenantRuntimeHost(host);
    return runtime === null ? null : inZone(runtime, 'id');
}

/**
 * The platform's own host's first label (`platform.<base>`, where the platform console is served). It is
 * one of the names no tenant may take, so this host never names a tenant.
 */
const PLATFORM_LABEL = 'platform';

/**
 * A tenant's runtime host beside the platform's host (`platform.<rest>` → `{tenant}.<rest>`), or `null`
 * when the host is not the platform's. Throws for anything that is not a tenant name.
 */
export function tenantHostBesidePlatform(platformHost: string, tenantName: string): string | null {
    const [first, ...rest] = platformHost.split('.');
    if (first !== PLATFORM_LABEL || rest.length === 0) return null;
    return [tenantNameOrThrow(tenantName), ...rest].join('.');
}
