// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import {
    signWebhookDelivery,
    verifyWebhookDelivery,
    WEBHOOK_DELIVERY_ID_HEADER,
    WEBHOOK_DELIVERY_ID_HEADER_LOWER,
    WEBHOOK_SIGNATURE_HEADER,
    WEBHOOK_SIGNATURE_HEADER_LOWER,
    WEBHOOK_SIGNATURE_TOLERANCE_SECONDS,
} from '../src/webhook-signature';

const NOW = 1_800_000_000;
const SIGNED = { secret: 'whsec', timestamp: NOW, deliveryId: '42', body: '{"event":"x"}' };
const header = signWebhookDelivery(SIGNED);
const verify = (overrides: Partial<{ secret: string; header: string | undefined; deliveryId: string | undefined; body: string; now: number }> = {}): boolean =>
    verifyWebhookDelivery({ secret: SIGNED.secret, header, deliveryId: SIGNED.deliveryId, body: SIGNED.body, now: NOW, ...overrides });

describe('verifying a webhook delivery', () => {
    it('names the two headers, and the lower-case spelling a Node receiver reads', () => {
        expect(WEBHOOK_SIGNATURE_HEADER).toBe('X-Webhook-Signature');
        expect(WEBHOOK_SIGNATURE_HEADER_LOWER).toBe('x-webhook-signature');
        expect(WEBHOOK_DELIVERY_ID_HEADER).toBe('X-Delivery-Id');
        expect(WEBHOOK_DELIVERY_ID_HEADER_LOWER).toBe('x-delivery-id');
    });

    it('verifies what it signed: t=<unix seconds>,v1=<hex HMAC-SHA256>', () => {
        expect(header).toMatch(new RegExp(`^t=${NOW},v1=[a-f0-9]{64}$`));
        expect(verify()).toBe(true);
    });

    it.each([
        ['another body', { body: '{"event":"y"}' }],
        ['another delivery id', { deliveryId: '43' }],
        ['another secret', { secret: 'other' }],
        ['no delivery id', { deliveryId: undefined }],
        ['no header', { header: undefined }],
        ['a header with no digest', { header: `t=${NOW}` }],
        ['a header with no time', { header: header.replace(/^t=\d+,/, '') }],
        ['a digest of another length', { header: `${header}00` }],
    ])('refuses %s', (_label, overrides) => {
        expect(verify(overrides)).toBe(false);
    });

    it('refuses a time outside the tolerance in either direction, and accepts one inside it', () => {
        expect(verify({ now: NOW + WEBHOOK_SIGNATURE_TOLERANCE_SECONDS })).toBe(true);
        expect(verify({ now: NOW + WEBHOOK_SIGNATURE_TOLERANCE_SECONDS + 1 })).toBe(false);
        expect(verify({ now: NOW - WEBHOOK_SIGNATURE_TOLERANCE_SECONDS - 1 })).toBe(false);
    });

    it('cannot have its time moved without the digest: the time is signed', () => {
        expect(verify({ header: header.replace(`t=${NOW}`, `t=${NOW + 10}`), now: NOW + 10 })).toBe(false);
    });
});
