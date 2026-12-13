// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { ZarelAuthError } from '../errors';
import type { RequireTokenCode } from './auth-headers';

/**
 * Guard that a plane's token is configured
 * before any network I/O is attempted.
 *
 * Called at the entry of every resource method in `client.runtime.*` and
 * `client.contract.*`, and of `client.runtime.mcp`. The check is pure and deterministic — no side
 * effects beyond the throw. The thrown `ZarelAuthError.code` is one of
 * `'runtime_token_missing'`, `'contract_token_missing'`, `'mcp_token_missing'` or `'platform_token_missing'`; server-issued
 * 401s use `'unauthorized'` and are raised by FetchClient instead.
 *
 * JWT-class and API-key-prefix validation is the server's
 * responsibility; this helper does NOT inspect token contents — only
 * presence.
 */
export function requireToken(token: string | undefined, code: RequireTokenCode): void {
    if (token && token.length > 0) return;
    throw new ZarelAuthError(code);
}
