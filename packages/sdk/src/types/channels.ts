// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// The channel-ops DTOs (SDK-local, zero-dependency mirror of the
// runtime API's channel schemas). The server validates requests; these
// are the typed client view.

export interface MintPartyTokenRequest {
    /** The recipient's keyed party pseudonym (64-hex). Channel is implied by the credential. */
    readonly party_ref: string;
    /**
     * Where the visitor came from, as a keyed pseudonym of their network address (64-hex, never the
     * address). State it when your parties are renewed at will, as a browser session is: the limit on
     * anonymous writes is counted by it. Without it, each party is its own source.
     */
    readonly source_ref?: string;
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
    readonly category?: string;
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
    readonly category?: string;
    readonly locales: ReadonlyArray<ChannelTemplateLocaleState>;
}

/**
 * What a directive answers for: a session's turn (a reply), the record a reaction's `message` effect was sent because of,
 * or the approval request an approver's notice tells of.
 */
export type ChannelDirectiveCorrelation =
    | { readonly session_key: string; readonly turn_seq: number }
    | { readonly origin: { readonly entity: string; readonly record_id: string; readonly rule: string } }
    | { readonly approval_notice: { readonly approval_request_id: string; readonly phase: 'raised' | 'reminder' | 'closed' } };

/** One action an approver's notice offers: rendered as a control the person presses, which sends `data` back. */
export interface ChannelDirectiveApprovalAction {
    readonly verdict: 'approved' | 'rejected';
    /** The action's words, in the language the notice was rendered in. */
    readonly label: string;
    /** An opaque token minted for this claim of the message, kept by the runtime only as its digest. */
    readonly data: string;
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
    readonly correlation: ChannelDirectiveCorrelation;
    readonly deadline_at?: string;
    /** The body to deliver. Audit records keep only the metadata; the body is returned only by this fetch. */
    readonly content: string;
    /** The two actions an approver's `raised` or `reminder` notice offers; absent on every other directive. */
    readonly actions?: readonly [ChannelDirectiveApprovalAction, ChannelDirectiveApprovalAction];
    /** On an approver's `closed` notice: the provider's id of the earlier notice's message, which this one edits. */
    readonly replaces?: string;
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
