// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Reading an edge's configuration from the environment, once at boot. A value that is missing or malformed aborts
 * the boot naming the VARIABLE, never its value (a secret is among them).
 */

import { tenantNameOrNull } from '@zarel-ai/sdk';

export type EdgeEnv = Readonly<Record<string, string | undefined>>;

/** Why a variable is refused: a closed list, so a boot refusal is a variable's name and one of these, and never a value. */
export type EdgeConfigProblem = 'required' | 'out_of_range' | 'not_a_url' | 'not_an_http_origin' | 'not_an_origin' | 'not_a_domain' | 'not_a_proxy_url';

export class EdgeConfigError extends Error {
    constructor(readonly variable: string, readonly problem: EdgeConfigProblem) {
        super('the edge configuration is refused');
        this.name = 'EdgeConfigError';
    }
}

/** A variable the environment holds of its own: `constructor` is no variable (code-patterns §9). */
const own = (env: EdgeEnv, name: string): string | undefined => (Object.prototype.hasOwnProperty.call(env, name) ? env[name] : undefined);

export const required = (env: EdgeEnv, name: string): string => {
    const value = own(env, name);
    if (value === undefined || value === '') throw new EdgeConfigError(name, 'required');
    return value;
};

export const integer = (env: EdgeEnv, name: string, fallback: number, min: number, max: number): number => {
    const raw = own(env, name);
    if (raw === undefined || raw === '') return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min || value > max) throw new EdgeConfigError(name, 'out_of_range');
    return value;
};

export const httpOrigin = (name: string, value: string): string => {
    let url: URL;
    try { url = new URL(value); } catch { throw new EdgeConfigError(name, 'not_a_url'); }
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username !== '' || url.password !== '') throw new EdgeConfigError(name, 'not_an_http_origin');
    return value;
};

/** `name`'s value as a bare origin (no path, query or fragment), normalised. */
export function originOf(env: EdgeEnv, name: string): string {
    const url = new URL(httpOrigin(name, required(env, name)));
    if ((url.pathname !== '/' && url.pathname !== '') || url.search !== '' || url.hash !== '') throw new EdgeConfigError(name, 'not_an_origin');
    return url.origin;
}

const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/** The domain tenants' hosts are labels of, from `ZAREL_BASE_DOMAIN`. */
export function baseDomainOf(env: EdgeEnv): string {
    const baseDomain = required(env, 'ZAREL_BASE_DOMAIN').toLowerCase();
    if (!DOMAIN.test(baseDomain)) throw new EdgeConfigError('ZAREL_BASE_DOMAIN', 'not_a_domain');
    return baseDomain;
}

/** The tenant a request's Host names under the base domain, or `undefined` for a host that is not one tenant's. */
export function tenantOfHost(host: string, baseDomain: string): string | undefined {
    const bare = host.toLowerCase().replace(/:\d+$/, '');
    const suffix = `.${baseDomain}`;
    if (!bare.endsWith(suffix)) return undefined;
    return tenantNameOrNull(bare.slice(0, -suffix.length)) ?? undefined;
}
