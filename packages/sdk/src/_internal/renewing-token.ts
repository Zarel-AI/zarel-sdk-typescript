// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * A short-lived token the SDK obtains itself and renews before it expires: the tenant's anonymous
 * session (`Zarel.anonymous`) and the token an API key is exchanged for (`runtimeApiKey`,
 * `contractApiKey`). One primitive for both, so the two cannot disagree on when a token is renewed
 * or on how many requests open one.
 */

/** What an issuer answers: the token and its lifetime in seconds. */
export interface IssuedToken {
    readonly access_token: string;
    readonly expires_in: number;
}

/** A token provider (`TokenInput`) and the handle that drops what it holds. */
export interface RenewingToken {
    /** The current token, obtaining one first when none is held or the one held is due for renewal. */
    readonly token: () => Promise<string>;
    /** Drop the held token (the server refused it): the next `token()` obtains a new one. */
    readonly invalidate: () => void;
}

/** Renew a token this long before it expires, so no request carries a dying token. */
const RENEW_MARGIN_MS = 30_000;

/**
 * When a token answered with `expires_in` seconds is renewed: the margin before it expires, or
 * halfway through a token shorter than twice the margin — never already in the past, which would
 * obtain one before every request. A token with no usable lifetime is used for the request that
 * obtained it and renewed on the next.
 */
export function renewAt(obtainedAt: number, expiresIn: number): number {
    if (!Number.isFinite(expiresIn) || expiresIn <= 0) return obtainedAt;
    const lifetime = expiresIn * 1000;
    return obtainedAt + Math.max(lifetime - RENEW_MARGIN_MS, lifetime / 2);
}

/**
 * A token obtained by `issue`, held until `renewAt`, obtained ONCE however many requests wait on it.
 * A failed `issue` is not held: the request that asked fails with its error, and the next one asks
 * again.
 */
export function renewingToken(issue: () => Promise<IssuedToken>): RenewingToken {
    let current: { token: string; renewAt: number } | null = null;
    let obtaining: Promise<string> | null = null;
    const token = async (): Promise<string> => {
        if (current !== null && Date.now() < current.renewAt) return current.token;
        obtaining ??= issue().then((issued) => {
            current = { token: issued.access_token, renewAt: renewAt(Date.now(), issued.expires_in) };
            return issued.access_token;
        }).finally(() => { obtaining = null; });
        return await obtaining;
    };
    return { token, invalidate: (): void => { current = null; } };
}
