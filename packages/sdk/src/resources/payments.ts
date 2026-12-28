// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { type FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';
import type { EventStreamHandle, EventStreamOptions } from '../types/events-stream';

/** A payment directive, as its claim answers it: what to ask the provider, and this claim's lease. */
export type PaymentDirectiveClaim = components['schemas']['PaymentDirectiveClaim'];
/** A directive the payments edge may claim now, as the claimable read lists it: what to ask the provider, and no lease yet. */
export type PaymentClaimableDirective = components['schemas']['PaymentClaimableDirective'];
/** What the stream announces: the id of a directive to look for in the claimable read. */
export interface PaymentDirectiveStreamEvent { readonly directive_id: string }
/** A payment directive's status after a step: the published `PaymentDirectiveStatus`. */
export type PaymentDirectiveStep = components['schemas']['PaymentDirectiveStep'];
export type PaymentDirectiveStatus = components['schemas']['PaymentDirectiveStatus'];
/** What the payments edge reports of its call: the port's three answers, without the lease the method takes. */
export type PaymentDirectiveReport = Omit<components['schemas']['PaymentDirectiveReportBody'], 'lease_token'>;
export type PaymentDirectiveProviderStatus = components['schemas']['PaymentDirectiveProviderStatusBody']['status'];
/** A directive being sent under a lease now, and the provider its service declares: what custody opens a key for. */
export type PaymentDirectiveHeld = components['schemas']['PaymentDirectiveHeld'];
/** The payments credential's own service and the provider it declares now. */
export type PaymentServiceOfCredential = components['schemas']['PaymentServiceOfCredential'];
/** A provider's event, as the payments edge's adapter normalized it. */
export type NormalizedPaymentEvent = components['schemas']['NormalizedPaymentEvent'];
/** What the runtime recorded for an event, and whether it answers an earlier delivery. */
export type PaymentEventAdmission = components['schemas']['PaymentEventAdmission'];

/** A payments service's credential as it is read back: masked, its API key's last four characters, never a secret. */
export type PaymentCredentialMetadata = components['schemas']['PaymentCredential'];

/**
 * The tenant's payment provider credentials, one per declared `payments.services[]` entry. Write-only: the runtime
 * forwards both secrets to edge-custody, which seals them, and keeps neither; `list` / `get` answer them masked.
 * Authorization: `read` on `credentials/payment_service` (writes take `update` on it); an unauthorized caller gets a 404 (never a 403)
 * and an empty list.
 */
export class PaymentCredentialsResource {
    constructor(private readonly client: FetchClient) {}

    /** Masked metadata for every declared service with a stored credential. */
    async list(): Promise<PaymentCredentialMetadata[]> {
        return await this.client.get<PaymentCredentialMetadata[]>('/runtime/payments/credentials', undefined, { operationId: 'listPaymentCredentials' });
    }

    /** Masked metadata for one declared service's credential. 404 if not authorized / not configured. */
    async get(service: string): Promise<PaymentCredentialMetadata> {
        return await this.client.get<PaymentCredentialMetadata>(
            `/runtime/payments/credentials/${encodeURIComponent(service)}`,
            undefined,
            { operationId: 'getPaymentCredential' },
        );
    }

}

/**
 * The payments edge's directive steps — claim, heartbeat, sending, report, provider status. The client
 * MUST be configured with the payments edge's `payments`-class credential as its runtime token: these are the
 * ONLY routes that accept it, and each acts for the credential's own service.
 */
export class PaymentDirectivesResource {
    constructor(private readonly client: FetchClient) {}

    private path(directiveId: string, step: string): string {
        return `/runtime/payments/directives/${encodeURIComponent(directiveId)}/${step}`;
    }

    /**
     * The directives the credential's service may claim now: `pending`, and `claimed` under an expired
     * lease, oldest first. The durable half of discovery — read it on connect and on each stream frame; a
     * frame lost loses nothing, because this still holds the directive.
     */
    async list(): Promise<{ directives: PaymentClaimableDirective[] }> {
        return await this.client.get<{ directives: PaymentClaimableDirective[] }>('/runtime/payments/directives/claimable', undefined, { operationId: 'runtimePaymentDirectivesClaimable' });
    }

    /**
     * Open the SSE stream of new directives of the credential's service (server-side filtered): liveness
     * only. `onDirective` fires per `payment.directive_created` frame with the directive's id; read `list()`
     * to find what to claim. Returns a teardown handle; the SDK's reconnecting SSE client keeps it open.
     */
    stream(
        onDirective: (event: PaymentDirectiveStreamEvent) => void,
        options: EventStreamOptions & { onError?: (err: unknown) => void; onOpen?: () => void } = {},
    ): EventStreamHandle {
        return this.client.openEventStream(
            '/runtime/payments/directives/stream',
            {
                onEvent: (event) => {
                    if (event.event !== 'payment.directive_created') return;
                    let data: { directive_id?: unknown } | undefined;
                    try {
                        data = typeof event.data === 'string'
                            ? JSON.parse(event.data) as { directive_id?: unknown }
                            : (event.data as { directive_id?: unknown } | undefined);
                    } catch {
                        return; // malformed frame — drop, never throw into onEvent
                    }
                    if (data && typeof data.directive_id === 'string') onDirective({ directive_id: data.directive_id });
                },
                ...(options.onError ? { onError: options.onError } : {}),
                ...(options.onOpen ? { onOpen: options.onOpen } : {}),
            },
            options,
        );
    }

    /**
     * Claim the directive under a lease of its own, answered as `lease_token`, which every later step of
     * this claim presents. Retried under the same key, it answers the same lease while this claim still
     * holds the directive; a `409` means the caller holds no lease of it and must not call the provider.
     */
    async claim(directiveId: string): Promise<PaymentDirectiveClaim> {
        return await this.client.post<PaymentDirectiveClaim>(this.path(directiveId, 'claim'), undefined, { operationId: 'runtimePaymentDirectivesClaim' });
    }

    /** Renew the lease of a claimed or sending directive, so a claim still being worked is not offered again. */
    async heartbeat(directiveId: string, leaseToken: string): Promise<PaymentDirectiveStep> {
        return await this.client.post<PaymentDirectiveStep>(this.path(directiveId, 'heartbeat'), { lease_token: leaseToken }, { operationId: 'runtimePaymentDirectivesHeartbeat' });
    }

    /**
     * About to call the provider, under the lease `leaseToken` names. Call it only after this answers:
     * from here an expired lease settles the directive `unknown`, and it is never asked for again.
     */
    async markSending(directiveId: string, leaseToken: string): Promise<PaymentDirectiveStep> {
        return await this.client.post<PaymentDirectiveStep>(this.path(directiveId, 'sending'), { lease_token: leaseToken }, { operationId: 'runtimePaymentDirectivesSending' });
    }

    /** What the provider answered the call under the lease `leaseToken` names, and the lease's release. */
    async report(directiveId: string, leaseToken: string, report: PaymentDirectiveReport): Promise<PaymentDirectiveStep> {
        return await this.client.post<PaymentDirectiveStep>(this.path(directiveId, 'report'), { ...report, lease_token: leaseToken }, { operationId: 'runtimePaymentDirectivesReport' });
    }

    /** The provider's own word on a call that may have reached it: it settles a `sending` or `unknown` directive. */
    async providerStatus(directiveId: string, status: PaymentDirectiveProviderStatus): Promise<PaymentDirectiveStep> {
        return await this.client.post<PaymentDirectiveStep>(this.path(directiveId, 'provider-status'), { status }, { operationId: 'runtimePaymentDirectivesProviderStatus' });
    }

    /**
     * Whether the directive is `sending` under `leaseToken` now, and the provider its service declares. A
     * `409` means it is not. What edge-custody asks, with the payments edge's credential, before it opens the
     * service's API key for the call; it reads and writes nothing else.
     */
    async held(directiveId: string, leaseToken: string): Promise<PaymentDirectiveHeld> {
        return await this.client.post<PaymentDirectiveHeld>(this.path(directiveId, 'held'), { lease_token: leaseToken }, { operationId: 'runtimePaymentDirectivesHeld' });
    }
}

/**
 * The provider-events door: the payments edge hands the runtime each event a provider reported, for the
 * credential's own service. The client MUST carry the payments edge's `payments`-class credential.
 */
export class PaymentEventsResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Apply one event. The provider's event id is its key: delivered again, it is answered what the first
     * delivery recorded, `duplicate: true`. A `503` kept nothing of it, and the client sends it again after
     * `Retry-After` within its retries; one it still answers is the caller's to redeliver.
     */
    async apply(event: NormalizedPaymentEvent): Promise<PaymentEventAdmission> {
        return await this.client.post<PaymentEventAdmission>('/runtime/payments/events', event, { operationId: 'runtimePaymentEventsApply' });
    }
}

/** The payments edge's surface of the runtime plane. */
export class RuntimePayments {
    readonly directives: PaymentDirectivesResource;
    readonly events: PaymentEventsResource;
    readonly credentials: PaymentCredentialsResource;

    constructor(private readonly client: FetchClient) {
        this.credentials = new PaymentCredentialsResource(client);
        this.directives = new PaymentDirectivesResource(client);
        this.events = new PaymentEventsResource(client);
    }

    /**
     * The credential's own service and the provider it declares now, read live. What edge-custody asks,
     * with the payments edge's credential, before it opens the service's webhook signing secret.
     */
    async service(): Promise<PaymentServiceOfCredential> {
        return await this.client.get<PaymentServiceOfCredential>('/runtime/payments/service', undefined, { operationId: 'runtimePaymentServiceGet' });
    }
}
