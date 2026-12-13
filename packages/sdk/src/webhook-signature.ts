// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * Verifying a webhook delivery: what a receiver of a tenant's webhooks imports. A separate entry
 * (`@zarel-ai/sdk/webhooks`), because it needs `node:crypto` and the SDK's root entry is also read by browsers.
 *
 * The signature header is `X-Webhook-Signature`, whose value is `t=<unix seconds>,v1=<hex HMAC-SHA256 of
 * "<t>.<delivery id>.<raw body>">` — the time and the delivery id are signed with the body, so a receiver can
 * refuse a replayed or re-keyed delivery. The sender's half (the header names and the signature) is `@zarel-ai/wire`'s,
 * which the engine's sender imports and this entry bundles at build, so what is signed and what is checked is one text.
 */
import { timingSafeEqual } from 'node:crypto';
import { WEBHOOK_DELIVERY_ID_HEADER, WEBHOOK_SIGNATURE_HEADER, signWebhookDelivery, signedDigest } from '@zarel-ai/wire/webhook-signature';

export { WEBHOOK_DELIVERY_ID_HEADER, WEBHOOK_SIGNATURE_HEADER, signWebhookDelivery };
export type { WebhookSigningInput } from '@zarel-ai/wire/webhook-signature';

/**
 * The same header as a receiver reads it. DERIVED, never spelled twice: Node lowercases every incoming header
 * name, so `req.headers` is keyed by this.
 */
export const WEBHOOK_SIGNATURE_HEADER_LOWER: Lowercase<typeof WEBHOOK_SIGNATURE_HEADER> =
    WEBHOOK_SIGNATURE_HEADER.toLowerCase() as Lowercase<typeof WEBHOOK_SIGNATURE_HEADER>;

/** The same header as a receiver reads it. */
export const WEBHOOK_DELIVERY_ID_HEADER_LOWER: Lowercase<typeof WEBHOOK_DELIVERY_ID_HEADER> =
    WEBHOOK_DELIVERY_ID_HEADER.toLowerCase() as Lowercase<typeof WEBHOOK_DELIVERY_ID_HEADER>;

/** How far a signed time may stand from the receiver's clock before the delivery is refused. */
export const WEBHOOK_SIGNATURE_TOLERANCE_SECONDS = 300;

/**
 * Whether a delivery's signature header holds for its delivery id and body, signed within the
 * tolerance of `now` (unix seconds). Constant-time on the digest. A receiver that cannot tell a
 * replay from a delivery deduplicates on `X-Delivery-Id`, which this also binds.
 */
export function verifyWebhookDelivery(input: {
    readonly secret: string;
    readonly header: string | undefined;
    readonly deliveryId: string | undefined;
    readonly body: string;
    readonly now: number;
}): boolean {
    if (input.header === undefined || input.deliveryId === undefined) return false;
    const parts = new Map(input.header.split(',').map((part) => {
        const at = part.indexOf('=');
        return [part.slice(0, at).trim(), part.slice(at + 1).trim()] as const;
    }));
    const timestamp = Number(parts.get('t'));
    const digest = parts.get('v1');
    if (!Number.isInteger(timestamp) || digest === undefined) return false;
    if (Math.abs(input.now - timestamp) > WEBHOOK_SIGNATURE_TOLERANCE_SECONDS) return false;
    const expected = Buffer.from(signedDigest({ secret: input.secret, timestamp, deliveryId: input.deliveryId, body: input.body }), 'hex');
    const given = Buffer.from(digest, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
}
