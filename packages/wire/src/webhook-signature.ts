// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The SIGNING half of a webhook delivery, held once: the engine's sender (`@zarel-ai/platform-utils`) imports it, and the
 * public `@zarel-ai/sdk/webhooks` bundles it at build beside the receiver's half (the verifier), so what a sender signs
 * and what a receiver checks cannot be two texts.
 *
 * The signature header is `X-Webhook-Signature`, whose value is `t=<unix seconds>,v1=<hex HMAC-SHA256 of
 * "<t>.<delivery id>.<raw body>">` — the time and the delivery id are signed with the body, so a receiver can
 * refuse a replayed or re-keyed delivery.
 */
import { createHmac } from 'node:crypto';

/** The canonical (wire) spelling of the signature header. */
export const WEBHOOK_SIGNATURE_HEADER = 'X-Webhook-Signature';

/**
 * The header that identifies a DELIVERY: the same on every attempt of one delivery and different for two
 * deliveries of one request. It is the key a receiver deduplicates on — a retry after a timeout carries it
 * again, because the first attempt may have arrived.
 */
export const WEBHOOK_DELIVERY_ID_HEADER = 'X-Delivery-Id';

export interface WebhookSigningInput {
    readonly secret: string;
    /** Unix seconds. */
    readonly timestamp: number;
    readonly deliveryId: string;
    /** The raw request body, exactly as sent. */
    readonly body: string;
}

/** The hex digest a delivery's `v1` carries. */
export const signedDigest = ({ secret, timestamp, deliveryId, body }: WebhookSigningInput): string =>
    createHmac('sha256', secret).update(`${timestamp}.${deliveryId}.${body}`).digest('hex');

/** The signature header's value for one attempt of one delivery. */
export function signWebhookDelivery(input: WebhookSigningInput): string {
    return `t=${input.timestamp},v1=${signedDigest(input)}`;
}
