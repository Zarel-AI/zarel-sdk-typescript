// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { type FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';
import type { EventStreamHandle, EventStreamOptions } from '../types/events-stream';
import type {
    MintPartyTokenRequest,
    PartyToken,
    ChannelDirectiveContent,
    ChannelSendResult,
    ChannelProviderStatus,
    ChannelDirectiveStreamEvent,
    ChannelTemplateApproval,
    ChannelTemplateState,
} from '../types/channels';

/** One directive of the egress outbox, as an operator reads it: metadata only. */
export type ChannelDirectiveRecord = components['schemas']['ChannelDirectiveRecord'];
/** A directive an adapter may claim now, as the claimable read lists it: metadata only. */
export type ChannelClaimableDirective = components['schemas']['ChannelClaimableDirective'];
/**
 * A channel party's structured action: `link` spends a link code; `approval_decision` is a press of one of the two
 * actions an approver's notice offered, carrying the token its button carried.
 */
export type ChannelPartyAction = components['schemas']['ChannelLinkAction'] | components['schemas']['ChannelApprovalDecisionAction'];

/** What a party's action came to: a link made, or what a press decided and the sentence to say back to the person. */
export type ChannelPartyActionResult = components['schemas']['ChannelActionResult'] | components['schemas']['ChannelApprovalDecisionResult'];

/** What an action of `kind` comes to. */
export type ChannelPartyActionResultOf<A extends ChannelPartyAction> = A extends { readonly kind: 'approval_decision' }
    ? components['schemas']['ChannelApprovalDecisionResult']
    : components['schemas']['ChannelActionResult'];

/** A directive's lifecycle status — the published `ChannelDirectiveStatus`. */
export type ChannelDirectiveStatus = components['schemas']['ChannelDirectiveStatus'];

/**
 * The channel operations the channel-ingress credential grants:
 * mint / subscribe / fetch(=claim) / sending / report / providerStatus. The client MUST be configured with a
 * `channel`-class credential as its runtime token; these are the ONLY routes that
 * accept it (asymmetric acceptance). This is the closed SDK duplex surface
 * a channel gateway uses. `listDirectives` is the exception: an operator's read of the outbox,
 * answered to a tenant token holding `read` on `channels/directives`, never to a channel credential.
 */
export class ChannelsResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * A channel party's structured action, posted by the channels edge under the PARTY token it minted (not the channel
     * credential): `link` spends a link code the party sent, binding the party to the person who asked for the code;
     * `approval_decision` decides the approval request a notice's pressed action names, as the person the party is
     * linked to, and answers the sentence to say back. A press refused throws, its error's `code` the reason and its
     * `message` the sentence to say back. `idempotencyKey` is the channels edge's, derived from the provider's id of the
     * message or the press, so a redelivery links or decides once.
     */
    async act<A extends ChannelPartyAction>(action: A, options: { readonly idempotencyKey: string }): Promise<ChannelPartyActionResultOf<A>> {
        return await this.client.post<ChannelPartyActionResultOf<A>>('/runtime/channels/actions', action, {
            operationId: 'runtimeChannelsAct',
            headers: { 'Idempotency-Key': options.idempotencyKey },
        });
    }

    /** Mint a short-TTL anonymous party token bound to (credential channel, party_ref). */
    async mint(request: MintPartyTokenRequest): Promise<PartyToken> {
        return await this.client.post<PartyToken>('/runtime/channels/mint', request, { operationId: 'runtimeChannelsMint' });
    }

    /**
     * fetch(=claim): take the delivery lease AND read the reply body. The answer's `lease_token` is
     * this claim's own, and `markSending` and `report` present it. A directive held under a live
     * lease, this caller's included, is 409.
     */
    async fetch(directiveId: string, hint?: { readonly kind: 'country' | 'language'; readonly value: string }): Promise<ChannelDirectiveContent> {
        return await this.client.get<ChannelDirectiveContent>(
            `/runtime/channels/directives/${encodeURIComponent(directiveId)}/content`,
            hint === undefined ? undefined : { locale_hint_kind: hint.kind, locale_hint: hint.value },
            { operationId: 'runtimeChannelsFetch' },
        );
    }

    /**
     * sending: about to hand the directive to the provider, under the lease `leaseToken` names. Send
     * only after this answers; from here a lost lease is never re-sent (the directive becomes
     * `unknown`). Called again under the same lease it refreshes the lease of a send in flight.
     */
    async markSending(directiveId: string, leaseToken: string): Promise<{ status: string }> {
        return await this.client.post<{ status: string }>(
            `/runtime/channels/directives/${encodeURIComponent(directiveId)}/sending`,
            { lease_token: leaseToken },
            { operationId: 'runtimeChannelsSending' },
        );
    }

    /**
     * providerStatus: the provider's own status for a message sent for `directiveId`. It settles a
     * send that left with no answer; for any other directive it changes nothing.
     */
    async providerStatus(directiveId: string, status: ChannelProviderStatus): Promise<{ status: string }> {
        return await this.client.post<{ status: string }>(
            `/runtime/channels/directives/${encodeURIComponent(directiveId)}/provider-status`,
            status,
            { operationId: 'runtimeChannelsProviderStatus' },
        );
    }

    /** report(=ack): what the send under the lease `leaseToken` names established, and the lease's release. */
    async report(directiveId: string, leaseToken: string, result: ChannelSendResult): Promise<{ status: string }> {
        return await this.client.post<{ status: string }>(
            `/runtime/channels/directives/${encodeURIComponent(directiveId)}/send-result`,
            { ...result, lease_token: leaseToken },
            { operationId: 'runtimeChannelsReport' },
        );
    }

    /**
     * templates: the credential's own channel's live templates, each with the approval the provider last reported. The adapter
     * submits to the provider each one it was never `submitted`, and keeps the rest in sync.
     */
    async templates(): Promise<{ templates: ChannelTemplateState[] }> {
        return await this.client.get<{ templates: ChannelTemplateState[] }>('/runtime/channels/templates', undefined, { operationId: 'runtimeChannelsTemplates' });
    }

    /** templateApproval: the provider's state of one template version of the credential's channel. A state: sent again it writes the same. */
    async templateApproval(templateId: string, version: number, report: { readonly locale: string; readonly status: ChannelTemplateApproval; readonly provider_template_id?: string }): Promise<{ status: ChannelTemplateApproval }> {
        return await this.client.put<{ status: ChannelTemplateApproval }>(
            `/runtime/channels/templates/${encodeURIComponent(templateId)}/versions/${String(version)}/approval`,
            report,
            { operationId: 'runtimeChannelsTemplateApproval' },
        );
    }

    /**
     * The egress outbox, newest first, optionally of one status — `unknown` lists every send that
     * left with no answer, for a person to check the provider. Metadata only.
     */
    async listDirectives(params: { readonly status?: ChannelDirectiveStatus; readonly limit?: number } = {}): Promise<{ directives: ChannelDirectiveRecord[] }> {
        const query: Record<string, string> = {};
        if (params.status !== undefined) query.status = params.status;
        if (params.limit !== undefined) query.limit = String(params.limit);
        return await this.client.get<{ directives: ChannelDirectiveRecord[] }>(
            '/runtime/channels/directives',
            Object.keys(query).length > 0 ? query : undefined,
            { operationId: 'runtimeChannelDirectivesList' },
        );
    }

    /** A directive's metadata (who it is for), read before its fetch claims it. Claims nothing. */
    async directive(directiveId: string): Promise<ChannelClaimableDirective> {
        return await this.client.get<ChannelClaimableDirective>(
            `/runtime/channels/directives/${encodeURIComponent(directiveId)}`,
            undefined,
            { operationId: 'runtimeChannelsDirective' },
        );
    }

    /**
     * claimable: the credential's own channel's directives that are `pending`, or `claimed` under an expired
     * lease, oldest first. The durable half of `subscribe` — read it on connect and after a gap, so a
     * directive created while the adapter was away is found without a notification. Metadata only: fetch
     * the body (which claims it) by id.
     */
    async claimable(): Promise<{ directives: ChannelClaimableDirective[] }> {
        return await this.client.get<{ directives: ChannelClaimableDirective[] }>('/runtime/channels/directives/claimable', undefined, { operationId: 'runtimeChannelsClaimable' });
    }

    /**
     * subscribe: open the SSE stream of new directives for the credential's own channel
     * (server-side filtered). `onDirective` fires per `channel.directive_created`
     * frame with the directive id to fetch. Returns a teardown handle. Uses the SDK's
     * dep-free reconnecting SSE client — no runtime deps added.
     */
    subscribe(
        onDirective: (event: ChannelDirectiveStreamEvent) => void,
        options: EventStreamOptions & { onError?: (err: unknown) => void; onOpen?: () => void } = {},
    ): EventStreamHandle {
        return this.client.openEventStream(
            '/runtime/channels/directives/stream',
            {
                onEvent: (event) => {
                    if (event.event !== 'channel.directive_created') return;
                    let data: { directive_id?: unknown } | undefined;
                    try {
                        data = typeof event.data === 'string'
                            ? JSON.parse(event.data) as { directive_id?: unknown }
                            : (event.data as { directive_id?: unknown } | undefined);
                    } catch {
                        return; // malformed frame — drop, never throw into onEvent
                    }
                    if (data && typeof data.directive_id === 'string') {
                        onDirective({ directive_id: data.directive_id });
                    }
                },
                ...(options.onError ? { onError: options.onError } : {}),
                ...(options.onOpen ? { onOpen: options.onOpen } : {}),
            },
            options,
        );
    }
}
