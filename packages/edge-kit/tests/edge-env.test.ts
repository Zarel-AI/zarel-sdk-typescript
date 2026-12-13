// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { EdgeConfigError, baseDomainOf, integer, originOf, required, tenantOfHost } from '../src/edge-env';

describe('an edge reads its configuration once and refuses a boot naming the variable, never the value', () => {
    it('names a tenant only by one label under the base domain', () => {
        expect(tenantOfHost('acme.zarel.local', 'zarel.local')).toBe('acme');
        expect(tenantOfHost('ACME.zarel.local:443', 'zarel.local')).toBe('acme');
        for (const host of ['zarel.local', 'a.b.zarel.local', 'acme.admin.zarel.local', 'acme.zarel.local.evil.test', '-x.zarel.local', '', 'evilzarel.local']) {
            expect(tenantOfHost(host, 'zarel.local')).toBeUndefined();
        }
    });

    it('refuses with the variable and a problem, and never a value', () => {
        const refusal = (f: () => unknown): EdgeConfigError => { try { f(); } catch (e) { return e as EdgeConfigError; } throw new Error('did not refuse'); };
        expect(refusal(() => required({}, 'X'))).toMatchObject({ variable: 'X', problem: 'required' });
        expect(refusal(() => required({ constructor: '' }, 'constructor'))).toMatchObject({ problem: 'required' });
        expect(refusal(() => integer({ N: '0' }, 'N', 4, 1, 64))).toMatchObject({ variable: 'N', problem: 'out_of_range' });
        expect(refusal(() => originOf({ U: 'http://h:1/v1' }, 'U'))).toMatchObject({ problem: 'not_an_origin' });
        expect(refusal(() => originOf({ U: 'http://u:pw@h:1' }, 'U')).message).not.toContain('pw');
        expect(refusal(() => baseDomainOf({ ZAREL_BASE_DOMAIN: 'localhost' }))).toMatchObject({ problem: 'not_a_domain' });
        expect(integer({}, 'N', 4, 1, 64)).toBe(4);
        expect(originOf({ U: 'http://h:1' }, 'U')).toBe('http://h:1');
        expect(baseDomainOf({ ZAREL_BASE_DOMAIN: 'Zarel.local' })).toBe('zarel.local');
    });
});
