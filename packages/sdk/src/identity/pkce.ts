// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * PKCE (RFC 7636, S256) and the random values an authorization request carries, over WebCrypto —
 * `globalThis.crypto`, which every browser holds and Node holds from 19 (18 only behind
 * `--experimental-global-webcrypto`), so the one implementation serves the browser, the CLI and a script.
 * Only an authorization REQUEST needs it: the device grant, refresh and revocation draw no random value.
 */

function base64url(bytes: Uint8Array): string {
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 32 random bytes, base64url: a verifier, a state or a nonce. */
export function randomToken(): string {
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    return base64url(bytes);
}

/** The S256 challenge of a verifier (RFC 7636 §4.2). */
export async function s256(verifier: string): Promise<string> {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return base64url(new Uint8Array(digest));
}
