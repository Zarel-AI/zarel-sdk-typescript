// A tenant's name is the first label of its hosts, untranslated, so every name is a valid DNS label and
// CSP host-source. Measured why: Chromium and Firefox drop a CSP host-source carrying `_`, so the
// Dashboard of every tenant whose host carried one could not reach its runtime host.

import {
    TENANT_NAME_FORM,
    adminHostOf,
    identityHostOf,
    runtimeHostOf,
    tenantHostBesidePlatform,
    tenantNameOrNull,
    tenantNameOrThrow,
} from '../src/tenant-host';

/** CSP `host-char` (letters, digits, `-`) and RFC 1123: no leading or trailing `-`, at most 63, no `--` at 3–4. */
const VALID_LABEL = /^(?!..--)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Every string up to a length, over a small alphabet that exercises `-` and `_` everywhere they may go. */
function* names(max: number): Generator<string> {
    const alphabet = ['a', 'b', '1', '-', '_'];
    const walk = function* (prefix: string): Generator<string> {
        if (prefix.length > 0) yield prefix;
        if (prefix.length === max) return;
        for (const c of alphabet) yield* walk(prefix + c);
    };
    yield* walk('');
}

describe('tenantNameOrThrow / tenantNameOrNull', () => {
    const all = [...names(6)];
    const valid = all.filter((n) => TENANT_NAME_FORM.test(n));

    it('the census is not empty, and it holds names with `-` in every legal position', () => {
        expect(valid.length).toBeGreaterThan(300);
        expect(valid.filter((n) => n.includes('-')).length).toBeGreaterThan(100);
    });

    it('every tenant name is its own host label: both directions answer it unchanged, and it is a valid DNS label and CSP host-source', () => {
        for (const name of valid) {
            expect(tenantNameOrThrow(name)).toBe(name);
            expect(tenantNameOrNull(name)).toBe(name);
            expect(name).toMatch(VALID_LABEL);
        }
    });

    it('no name carries `_`, whatever else it holds', () => {
        expect(valid.filter((n) => n.includes('_'))).toEqual([]);
        expect(all.filter((n) => n.includes('_')).length).toBeGreaterThan(1000);
    });

    it.each(['acme-', '-acme', 'ac--me', '1acme', 'Acme', 'ac_me', 'acme_corp', 'ac.me', ''])('refuses %j as a tenant name, naming no host', (bad) => {
        expect(() => tenantNameOrThrow(bad)).toThrow(/is not a tenant name/);
        expect(tenantNameOrNull(bad)).toBeNull();
    });

    it('the demo names, as their hosts spell them', () => {
        expect(tenantNameOrThrow('demo-fintech-credit')).toBe('demo-fintech-credit');
        expect(tenantNameOrNull('demo-fintech-credit')).toBe('demo-fintech-credit');
        expect(tenantNameOrThrow('accounts')).toBe('accounts');
    });

    it('host to host: a runtime host and its admin host', () => {
        expect(adminHostOf('demo-fintech-credit.zarel.local')).toBe('demo-fintech-credit.admin.zarel.local');
        expect(runtimeHostOf('demo-fintech-credit.admin.zarel.local')).toBe('demo-fintech-credit.zarel.local');
        expect(adminHostOf('demo_fintech_credit.zarel.local')).toBeNull();
        expect(runtimeHostOf('demo_fintech_credit.admin.zarel.local')).toBeNull();
        expect(adminHostOf('localhost')).toBeNull();
    });

    it('host to host: the identity host of a runtime or an admin host, and back (ADR-0148 D1)', () => {
        expect(identityHostOf('demo-fintech-credit.zarel.local')).toBe('demo-fintech-credit.id.zarel.local');
        expect(identityHostOf('demo-fintech-credit.admin.zarel.local')).toBe('demo-fintech-credit.id.zarel.local');
        expect(runtimeHostOf('demo-fintech-credit.id.zarel.local')).toBe('demo-fintech-credit.zarel.local');
        expect(identityHostOf('demo-fintech-credit.id.zarel.local')).toBeNull();
        expect(identityHostOf('demo_fintech_credit.zarel.local')).toBeNull();
        expect(identityHostOf('localhost')).toBeNull();
    });

    it('a zone host is not a runtime host: no zone is ever written twice', () => {
        expect(adminHostOf('demo-fintech-credit.admin.zarel.local')).toBeNull();
        expect(adminHostOf('demo-fintech-credit.id.zarel.local')).toBeNull();
    });

    it('a tenant beside the platform\'s host: its name on the same base, and nothing from another host', () => {
        expect(tenantHostBesidePlatform('platform.zarel.local', 'accounts')).toBe('accounts.zarel.local');
        expect(tenantHostBesidePlatform('platform.zarel.local', 'demo-fintech-credit')).toBe('demo-fintech-credit.zarel.local');
        expect(tenantHostBesidePlatform('platform.zarel.local:8443', 'accounts')).toBe('accounts.zarel.local:8443');
        expect(identityHostOf(tenantHostBesidePlatform('platform.zarel.ai', 'accounts') ?? '')).toBe('accounts.id.zarel.ai');
        expect(tenantHostBesidePlatform('accounts.zarel.local', 'accounts')).toBeNull();
        expect(tenantHostBesidePlatform('platform', 'accounts')).toBeNull();
        expect(() => tenantHostBesidePlatform('platform.zarel.local', 'demo_fintech')).toThrow(/is not a tenant name/);
    });
});
