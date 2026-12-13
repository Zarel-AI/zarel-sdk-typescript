// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// The channel-ops DTOs (SDK-local, zero-dependency mirror of the
// runtime API's channel schemas). The server validates requests; these
// are the typed client view.

export interface MintPartyTokenRequest {
    /** The recipient's keyed party pseudonym (64-hex). Channel is implied by the credential. */
    readonly party_ref: string;
}

export interface PartyToken {
    readonly token: string;
    readonly expires_at: string;
}

/** The provider's approval of a template version. */
export type ChannelTemplateApproval = 'pending' | 'approved' | 'paused' | 'rejected';

/** Which link of the locale chain chose the locale a template's body was rendered in. */
export type ChannelTemplateLocaleSource = 'record' | 'transport_hint' | 'canonical';

export interface ChannelDirectiveTemplate {
    readonly id: string;
    readonly version: number;
    /** The locale the runtime rendered the body in, and the link of its chain that chose it. */
    readonly locale: string;
    readonly locale_source: ChannelTemplateLocaleSource;
    /** The provider's approval of THAT locale's template. */
    readonly approval: ChannelTemplateApproval;
    readonly category?: 'utility' | 'marketing' | 'authentication';
    readonly parameters: ReadonlyArray<{ readonly name: string; readonly value: string }>;
}

/** One locale of a template version: its text, and what the provider reported of it. */
export interface ChannelTemplateLocaleState {
    readonly locale: string;
    readonly body: string;
    readonly approval: ChannelTemplateApproval;
    /** Whether the provider was ever asked about this locale. */
    readonly submitted: boolean;
    readonly provider_template_id?: string;
}

/** One template version of the credential's channel as the contract declares it, with each locale's body and what the provider reported of it. */
export interface ChannelTemplateState {
    readonly template_id: string;
    readonly version: number;
    readonly variables: ReadonlyArray<{ readonly name: string; readonly example?: string }>;
    readonly category?: 'utility' | 'marketing' | 'authentication';
    readonly locales: ReadonlyArray<ChannelTemplateLocaleState>;
}

/** The fetch(=claim) response: the directive metadata PLUS the resolved body. */
export interface ChannelDirectiveContent {
    readonly id: string;
    /** This claim's lease: `markSending` and `report` present it, and a later claim's is another. */
    readonly lease_token: string;
    readonly channel_name: string;
    readonly recipient_ref: string;
    readonly content_ref: string;
    readonly delivery_mode: 'freeform' | 'template' | 'deferred';
    /**
     * The template the directive names, with what a provider that sends the template needs: the approval the runtime holds for
     * that version (`pending` when the provider was never asked), the locale rendered and the category the contract declares, and what each
     * variable takes now, in the template's own order.
     */
    readonly template?: ChannelDirectiveTemplate;
    readonly correlation: { readonly session_key: string; readonly turn_seq: number };
    readonly deadline_at?: string;
    /** The reply body to deliver. Audit records keep only the metadata; the body is returned only by this fetch. */
    readonly content: string;
    /**
     * The address of a person a `message` reaches through a `personal` field of a record, opened at this fetch and handed to the
     * adapter in transit. Held by no directive, log, chain record or edge-custody table; absent for a party the channel already knows.
     */
    readonly recipient_address?: string;
}

/**
 * What a send established. `unknown`: the send left and no answer said whether the provider has
 * it — never retried; the provider's own status settles it. `report` sends it with the lease it was
 * sent under.
 */
export interface ChannelSendResult {
    readonly status: 'accepted' | 'failed' | 'deferred' | 'unknown';
    readonly provider_message_id?: string;
    readonly attested_by: 'runtime' | 'channel_provider';
}

/** A provider's own status for a message sent for a directive (it echoes the directive id). */
export interface ChannelProviderStatus {
    readonly status: 'sent' | 'delivered' | 'read' | 'failed';
    readonly provider_message_id: string;
    readonly provider_timestamp?: string;
}

/** A `channel.directive_created` event off the subscribe stream. */
export interface ChannelDirectiveStreamEvent {
    readonly directive_id: string;
}
