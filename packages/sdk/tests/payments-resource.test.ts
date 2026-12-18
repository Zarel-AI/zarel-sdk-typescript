// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { describe, it, expect, jest } from '@jest/globals';
import type { FetchClient } from '../src/_internal/fetch-client';
import { PaymentCredentialsResource, PaymentDirectivesResource, PaymentEventsResource, RuntimePayments } from '../src/resources/payments';
import { RUNTIME_OPERATIONS } from '../src/generated/unwrap-map';

function resourceWith(post: jest.Mock): PaymentDirectivesResource {
    return new PaymentDirectivesResource({ post } as unknown as FetchClient);
}

describe('PaymentDirectivesResource (the payments edge\'s directive steps)', () => {
    it('claim POSTs no body to the directive\'s claim route (URL-encoded id)', async () => {
        const post = jest.fn(async (..._args: unknown[]) => ({ id: 'd/1', lease_token: 'l' }));
        await resourceWith(post).claim('d/1');
        expect(post).toHaveBeenCalledWith('/runtime/payments/directives/d%2F1/claim', undefined, { operationId: 'runtimePaymentDirectivesClaim' });
    });

    it('heartbeat and markSending POST the claim\'s lease', async () => {
        const post = jest.fn(async (..._args: unknown[]) => ({ id: 'd1', status: 'sending' }));
        const r = resourceWith(post);
        await r.heartbeat('d1', 'lease-1');
        await r.markSending('d1', 'lease-1');
        expect(post).toHaveBeenNthCalledWith(1, '/runtime/payments/directives/d1/heartbeat', { lease_token: 'lease-1' }, { operationId: 'runtimePaymentDirectivesHeartbeat' });
        expect(post).toHaveBeenNthCalledWith(2, '/runtime/payments/directives/d1/sending', { lease_token: 'lease-1' }, { operationId: 'runtimePaymentDirectivesSending' });
    });

    it('report POSTs the answer under the claim\'s lease, and providerStatus the provider\'s word', async () => {
        const post = jest.fn(async (..._args: unknown[]) => ({ id: 'd1', status: 'sent' }));
        const r = resourceWith(post);
        await r.report('d1', 'lease-1', { status: 'refused', refusal_code: 'declined' });
        await r.providerStatus('d1', 'failed');
        expect(post).toHaveBeenNthCalledWith(1, '/runtime/payments/directives/d1/report',
            { status: 'refused', refusal_code: 'declined', lease_token: 'lease-1' }, { operationId: 'runtimePaymentDirectivesReport' });
        expect(post).toHaveBeenNthCalledWith(2, '/runtime/payments/directives/d1/provider-status', { status: 'failed' }, { operationId: 'runtimePaymentDirectivesProviderStatus' });
    });

    it('held POSTs the lease custody was handed, to the directive\'s held route', async () => {
        const post = jest.fn(async (..._args: unknown[]) => ({ id: 'd1', service: 'stripe_main', provider: 'fake', kind: 'checkout' }));
        await resourceWith(post).held('d1', 'lease-1');
        expect(post).toHaveBeenCalledWith('/runtime/payments/directives/d1/held', { lease_token: 'lease-1' }, { operationId: 'runtimePaymentDirectivesHeld' });
    });

    it('the transport retries the steps that declare Idempotency-Key, and sends the provider\'s word once', () => {
        expect(RUNTIME_OPERATIONS.runtimePaymentDirectivesClaim.idempotent).toBe(true);
        expect(RUNTIME_OPERATIONS.runtimePaymentDirectivesHeartbeat.idempotent).toBe(true);
        expect(RUNTIME_OPERATIONS.runtimePaymentDirectivesSending.idempotent).toBe(true);
        expect(RUNTIME_OPERATIONS.runtimePaymentDirectivesReport.idempotent).toBe(true);
        expect(RUNTIME_OPERATIONS.runtimePaymentDirectivesProviderStatus.idempotent).toBe(false);
    });
});

describe('PaymentDirectivesResource discovery (the claimable read and the liveness stream)', () => {
    it('list GETs the claimable read, which is the durable half of discovery', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ directives: [] }));
        await new PaymentDirectivesResource({ get } as unknown as FetchClient).list();
        expect(get).toHaveBeenCalledWith('/runtime/payments/directives/claimable', undefined, { operationId: 'runtimePaymentDirectivesClaimable' });
    });

    it('stream opens the SSE stream and fires onDirective only for payment.directive_created frames', () => {
        let captured: { onEvent: (e: unknown) => void } | undefined;
        const openEventStream = jest.fn((_path: string, handlers: { onEvent: (e: unknown) => void }, _options?: unknown) => {
            captured = handlers;
            return { close: jest.fn() };
        });
        const seen: string[] = [];
        new PaymentDirectivesResource({ openEventStream } as unknown as FetchClient).stream((e) => seen.push(e.directive_id));

        expect(openEventStream).toHaveBeenCalledWith('/runtime/payments/directives/stream', expect.anything(), expect.anything());
        captured!.onEvent({ event: 'channel.directive_created', data: { directive_id: 'IGNORED' } });
        captured!.onEvent({ event: 'payment.directive_created', data: { directive_id: 'd1' } });
        captured!.onEvent({ event: 'payment.directive_created', data: '{"directive_id":"d2"}' });
        captured!.onEvent({ event: 'payment.directive_created', data: 'not json' });
        expect(seen).toEqual(['d1', 'd2']);
    });
});

describe('PaymentCredentialsResource (the four verbs every credential has)', () => {
    const client = (): { get: jest.Mock; put: jest.Mock; del: jest.Mock } => ({
        get: jest.fn(async (..._args: unknown[]) => ({})),
        put: jest.fn(async (..._args: unknown[]) => ({})),
        del: jest.fn(async (..._args: unknown[]) => undefined),
    });

    it('lists the masked credentials', async () => {
        const c = client();
        await new PaymentCredentialsResource(c as unknown as FetchClient).list();
        expect(c.get).toHaveBeenCalledWith('/runtime/payments/credentials', undefined, { operationId: 'listPaymentCredentials' });
    });

    it('reads one service\'s masked credential, its name encoded', async () => {
        const c = client();
        await new PaymentCredentialsResource(c as unknown as FetchClient).get('cards/eu');
        expect(c.get).toHaveBeenCalledWith('/runtime/payments/credentials/cards%2Feu', undefined, { operationId: 'getPaymentCredential' });
    });

    it('every verb names an operation the published document holds', () => {
        for (const id of ['listPaymentCredentials', 'getPaymentCredential']) {
            expect(Object.keys(RUNTIME_OPERATIONS)).toContain(id);
        }
    });
});

describe('RuntimePayments.service (the credential\'s own service)', () => {
    it('GETs the credential\'s service, naming no service of its own', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ service: 'stripe_main', provider: 'fake' }));
        await new RuntimePayments({ get } as unknown as FetchClient).service();
        expect(get).toHaveBeenCalledWith('/runtime/payments/service', undefined, { operationId: 'runtimePaymentServiceGet' });
    });
});

describe('PaymentEventsResource (the provider-events door)', () => {
    it('apply POSTs the normalized event to the door, which may be sent again: the event id is its key', async () => {
        const post = jest.fn(async (..._args: unknown[]) => ({ duplicate: false, answer: { transaction_id: 3, moved: true, status: 'succeeded', outcome: 'applied' } }));
        const event = { event_id: 'evt_1', type: 'payment.succeeded' as const, occurred_at: '2026-11-14T10:00:00Z', provider_ref: 'pay_1', reference: 'directive-1' };
        await new PaymentEventsResource({ post } as unknown as FetchClient).apply(event);
        expect(post).toHaveBeenCalledWith('/runtime/payments/events', event, { operationId: 'runtimePaymentEventsApply' });
        // Declared idempotent, so the client retries a 503 under its Retry-After rather than surfacing it.
        expect(RUNTIME_OPERATIONS.runtimePaymentEventsApply.idempotent).toBe(true);
    });
});
