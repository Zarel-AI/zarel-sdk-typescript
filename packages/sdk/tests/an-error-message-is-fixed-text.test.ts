// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { describe, expect, it } from '@jest/globals';
import { thrownTextOf, ZarelAPIError, ZarelAuthError, ZarelError, ZarelTimeoutError } from '../src/errors';

/**
 * A server that relays an SDK error logs its `message`, and a server's words may quote what the request
 * supplied, so a `message` is fixed text and what the server said rides `reason`.
 */
describe('an SDK error\'s message is fixed text', () => {
    const SECRET = 'jane@example.com is already taken';

    it('a server\'s words never reach an API error\'s message, and a person reads them', () => {
        const err = new ZarelAPIError(422, 'validation', 'unique_violation', SECRET);
        expect(err.message).toBe('The Zarel API refused the request');
        expect(err.message).toBe(new ZarelAPIError(500, 'x', 'y', 'z').message);
        expect(err.stack).not.toContain(SECRET);
        expect(err.reason).toBe(SECRET);
        expect(thrownTextOf(err)).toBe(SECRET);
    });

    it('a 401\'s words never reach an auth error\'s message, and a person reads them', () => {
        const err = new ZarelAuthError('unauthorized', SECRET);
        expect(err.message).toBe('The Zarel API refused the credential');
        expect(thrownTextOf(err)).toBe(SECRET);
    });

    it('an auth error with no words reads as its code\'s sentence', () => {
        const err = new ZarelAuthError('mcp_token_missing');
        expect(err.message).toBe('mcp token not configured — pass mcpToken to the Zarel constructor');
        expect(thrownTextOf(err)).toBe(err.message);
    });

    it('the base carries a reason beside its literal message', () => {
        const err = new ZarelError('unmapped operation', { reason: 'ghostOp' });
        expect(err.message).toBe('unmapped operation');
        expect(thrownTextOf(err)).toBe('ghostOp');
    });

    it('a timeout carries its limit in a field', () => {
        const err = new ZarelTimeoutError(1500);
        expect(err.message).toBe('The request timed out');
        expect(err.timeoutMs).toBe(1500);
    });

    it('thrownTextOf reads any thrown value by its shape', () => {
        expect(thrownTextOf(new ZarelError('fixed'))).toBe('fixed');
        expect(thrownTextOf(new TypeError('fetch failed'))).toBe('fetch failed');
        expect(thrownTextOf({ reason: 'a copy from another bundle', message: 'its fixed text' })).toBe('a copy from another bundle');
        expect(thrownTextOf(Object.assign(new Error('its fixed text'), { reason: '' }))).toBe('its fixed text');
        expect(thrownTextOf({ message: 'a plain object' })).toBe('a plain object');
        expect(thrownTextOf('a thrown string')).toBe('a thrown string');
        expect(thrownTextOf({})).toBe('An unknown failure');
        expect(thrownTextOf(null)).toBe('null');
    });
});
