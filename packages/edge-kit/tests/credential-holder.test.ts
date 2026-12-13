// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { CredentialHolder } from '../src/credential-holder';

const at = (ms: number): Date => new Date(1_700_000_000_000 + ms);

describe('the edge holds its own credential in memory and asks custody again only near its end', () => {
    it('asks once for concurrent callers, keeps it while it is valid, and asks again within the renew window', async () => {
        let clock = 0;
        let reads = 0;
        const holder = new CredentialHolder({
            read: async (): Promise<{ credential: string; expires_at: string }> => { reads += 1; return { credential: `c${reads}`, expires_at: at(clock + 600_000).toISOString() }; },
            now: (): Date => at(clock),
            renewBeforeMs: 60_000, maxAgeMs: 3_600_000,
        });
        expect(holder.current()).toBeUndefined();
        expect(await Promise.all([holder.ensure(), holder.ensure()])).toEqual(['c1', 'c1']);
        expect(reads).toBe(1);
        clock = 300_000;
        expect(await holder.ensure()).toBe('c1');
        clock = 560_000;
        expect(await holder.ensure()).toBe('c2');
        expect(holder.current()).toBe('c2');
    });

    it('asks again once the credential is older than its bound, however far from expiry: custody revokes the one it replaced', async () => {
        let clock = 0;
        let reads = 0;
        const holder = new CredentialHolder({
            read: async (): Promise<{ credential: string; expires_at: string }> => { reads += 1; return { credential: `c${reads}`, expires_at: at(clock + 180 * 86_400_000).toISOString() }; },
            now: (): Date => at(clock),
            renewBeforeMs: 60_000, maxAgeMs: 600_000,
        });
        expect(await holder.ensure()).toBe('c1');
        clock = 599_000;
        expect(await holder.ensure()).toBe('c1');
        clock = 601_000;
        expect(await holder.ensure()).toBe('c2');
    });

    it('keeps the credential held when custody is down while it is still valid, and throws once it is not', async () => {
        let clock = 0;
        let down = false;
        const holder = new CredentialHolder({
            read: async (): Promise<{ credential: string; expires_at: string }> => { if (down) throw new Error('down'); return { credential: 'c1', expires_at: at(100_000).toISOString() }; },
            now: (): Date => at(clock),
            renewBeforeMs: 60_000, maxAgeMs: 3_600_000,
        });
        await holder.ensure();
        down = true;
        clock = 50_000;
        await expect(holder.ensure()).resolves.toBe('c1');
        clock = 100_000;
        await expect(holder.ensure()).rejects.toThrow('down');
    });

    it('refuses an answer with no readable expiry and holds nothing of it', async () => {
        const holder = new CredentialHolder({ read: async (): Promise<{ credential: string; expires_at: string }> => ({ credential: 'c', expires_at: 'soon' }), now: (): Date => at(0), renewBeforeMs: 0, maxAgeMs: 3_600_000 });
        await expect(holder.ensure()).rejects.toThrow('no readable expiry');
        expect(holder.current()).toBeUndefined();
    });
});
