// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * An edge's own credential for one scope (a payments `(tenant, service)`, a channels `(tenant, channel)`), held in memory only
 * (auth-identity). Custody stores it and its reconciliation renews it; this holder asks custody for it, keeps it
 * until shortly before it expires, or until it is older than a bound, and asks again, and never writes it anywhere. A failed ask keeps the credential
 * already held while it is still valid and throws once it is not, so a custody that is briefly down costs nothing.
 */

/** What custody answers an edge for its own credential: the bearer and when it ends. */
export interface EdgeCredential {
    readonly credential: string;
    readonly expires_at: string;
}

export interface CredentialHolderOptions {
    readonly read: () => Promise<EdgeCredential>;
    readonly now: () => Date;
    /** The credential is asked for again when less than this remains of it. */
    readonly renewBeforeMs: number;
    /**
     * And when it has been held this long, whatever remains of it: custody renews a credential well before it expires and
     * revokes the one it replaces by jti, so a holder that waited for the expiry would present a revoked bearer for weeks.
     */
    readonly maxAgeMs: number;
}

export class CredentialHolder {
    private held: { readonly credential: string; readonly expiresAt: number; readonly readAt: number } | undefined;
    private asking: Promise<string> | undefined;

    constructor(private readonly options: CredentialHolderOptions) {}

    /** The credential held, valid now: asked of custody when none is held or the one held is near its expiry. */
    async ensure(): Promise<string> {
        const { held } = this;
        const now = this.options.now().getTime();
        if (held !== undefined && held.expiresAt - now > this.options.renewBeforeMs && now - held.readAt < this.options.maxAgeMs) return held.credential;
        this.asking ??= this.ask().finally(() => { this.asking = undefined; });
        try {
            return await this.asking;
        } catch (error) {
            if (held !== undefined && held.expiresAt > this.options.now().getTime()) return held.credential;
            throw error;
        }
    }

    /** The credential held, with no read; `undefined` before the first `ensure()` has answered. */
    current(): string | undefined {
        return this.held?.credential;
    }

    private async ask(): Promise<string> {
        const { credential, expires_at: expiresAt } = await this.options.read();
        const at = Date.parse(expiresAt);
        if (!Number.isFinite(at)) throw new Error('custody answered a credential with no readable expiry');
        this.held = { credential, expiresAt: at, readAt: this.options.now().getTime() };
        return credential;
    }
}
