// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { causeOf, edgeLogger } from '../src/edge-log';

const { lineOf } = edgeLogger(['webhook_fault'] as const, ['service', 'reason', 'cause', 'at', 'status'] as const);

describe('QI-005 an edge logs a closed vocabulary of tokens', () => {
    it('keeps a token and drops anything address-shaped, long, spaced or undeclared', () => {
        const line = lineOf('webhook_fault', {
            service: 'cobros', reason: 'buyer@acme.test', cause: 'x'.repeat(65), at: 'has space', status: 502,
            ...({ body: 'free text', payer: 'x' } as object),
        });
        expect(JSON.parse(line)).toEqual({ event: 'webhook_fault', service: 'cobros', status: 502 });
    });

    it('logs a fault as its class name alone, never its message', () => {
        class StripeDown extends Error { constructor() { super('card 4242 for buyer@acme.test'); this.name = 'StripeDown'; } }
        expect(causeOf(new StripeDown())).toBe('StripeDown');
        expect(causeOf('a string')).toBe('string');
        const odd = new Error('x'); odd.name = 'a@b.c d';
        expect(causeOf(odd)).toBe('Error');
    });
});
