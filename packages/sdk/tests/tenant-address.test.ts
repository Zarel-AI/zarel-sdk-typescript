// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import {
    buildContractApiBaseUrl, buildRuntimeApiBaseUrl, buildSubdomainOrigin, buildSubdomainOriginPattern, buildTenantAdminOrigin,
    buildTenantIdentityOrigin, buildTenantSubdomainOrigin, getApiPathPrefix, getBaseDomain,
} from '../src/tenant-address';

const ZAREL = { baseDomain: 'zarel.ai' };

describe('a tenant\'s addresses, from the installation the caller states', () => {
    afterEach(() => { delete process.env.ZAREL_BASE_DOMAIN; delete process.env.ZAREL_PUBLIC_PROTOCOL; delete process.env.ZAREL_TENANT_API_PATH_PREFIX; });

    it('builds every plane\'s address from the base domain, over https and /v1 unless stated', () => {
        expect(buildTenantSubdomainOrigin('acme', ZAREL)).toBe('https://acme.zarel.ai');
        expect(buildRuntimeApiBaseUrl('acme', ZAREL)).toBe('https://acme.zarel.ai/v1');
        expect(buildTenantAdminOrigin('acme', ZAREL)).toBe('https://acme.admin.zarel.ai');
        expect(buildContractApiBaseUrl('acme', ZAREL)).toBe('https://acme.admin.zarel.ai/v1');
        expect(buildTenantIdentityOrigin('acme', ZAREL)).toBe('https://acme.id.zarel.ai');
        expect(buildSubdomainOrigin('docs', ZAREL)).toBe('https://docs.zarel.ai');
    });

    it('honours a stated protocol and prefix, and tidies a base domain and a prefix', () => {
        const local = { baseDomain: '.zarel.local/', protocol: 'http', apiPathPrefix: 'api/' } as const;
        expect(getBaseDomain(local)).toBe('zarel.local');
        expect(getApiPathPrefix(local)).toBe('/api');
        expect(buildRuntimeApiBaseUrl('acme', local)).toBe('http://acme.zarel.local/api');
        expect(getApiPathPrefix({ baseDomain: 'x.y', apiPathPrefix: '/' })).toBe('');
        expect(buildContractApiBaseUrl('acme', { baseDomain: 'x.y', apiPathPrefix: '' })).toBe('https://acme.admin.x.y');
    });

    it('reads nothing from the environment', () => {
        process.env.ZAREL_BASE_DOMAIN = 'elsewhere.test';
        process.env.ZAREL_PUBLIC_PROTOCOL = 'http';
        process.env.ZAREL_TENANT_API_PATH_PREFIX = '/other';
        expect(buildRuntimeApiBaseUrl('acme', ZAREL)).toBe('https://acme.zarel.ai/v1');
    });

    it('refuses a value that is no tenant name, so it reshapes no host', () => {
        for (const bad of ['', 'a_b', 'a.b', 'A', '-a', 'a/b']) {
            expect(() => buildTenantSubdomainOrigin(bad, ZAREL)).toThrow();
            expect(() => buildTenantAdminOrigin(bad, ZAREL)).toThrow();
            expect(() => buildTenantIdentityOrigin(bad, ZAREL)).toThrow();
        }
    });

    it('matches a subdomain origin, and admits a port only for a local-development domain', () => {
        const prod = buildSubdomainOriginPattern(ZAREL);
        expect(prod.test('https://acme.zarel.ai')).toBe(true);
        expect(prod.test('https://acme.zarel.ai:8443')).toBe(false);
        expect(prod.test('http://acme.zarel.ai')).toBe(false);
        expect(prod.test('https://zarel.ai')).toBe(false);
        expect(prod.test('https://acme.zarelxai')).toBe(false);
        const local = buildSubdomainOriginPattern({ baseDomain: 'zarel.local' });
        expect(local.test('https://acme.zarel.local:8443')).toBe(true);
    });
});
