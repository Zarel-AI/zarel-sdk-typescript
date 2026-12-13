// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { type FetchClient, localeQueryOrUndefined } from '../_internal/fetch-client';
import { awaitSettled, type SettleTiming } from '../_internal/settle';
import { PagePromise, bareArrayOffset, type PageParams } from '../_internal/pagination';
import type {
    ConfirmationDecisionRequest,
    ConversationTurnReplay,
    ConversationRequest,
    ConversationResponse,
    ConversationTurnAccepted,
} from '../types/conversation';
import { isTurnAccepted, isTurnReplay } from '../types/conversation';
import type {
    ConversationSessionListParams,
    ConversationSessionListResponse,
    ConversationSessionDetailResponse,
    ConversationSessionActionsResponse,
    ConversationSessionSummary,
    ConversationTurnRecord,
} from '../types/conversation-sessions';
import type { LocaleOptions } from '../types/locale';

function appendLocale(path: string, options?: LocaleOptions): string {
    if (!options?.locale) return path;
    const sep = path.includes('?') ? '&' : '?';
    return `${path}${sep}locale=${encodeURIComponent(options.locale)}`;
}

/** How a turn is sent: its locale, and the key it is carried out once under. */
export interface SendOptions extends LocaleOptions {
    /**
     * The `Idempotency-Key`, 64 lowercase hex characters. A turn sent again under one key by one actor, on one
     * session, is kept once: the second answers {@link ConversationTurnReplay}. The client mints one per call when
     * it is not given and sends every retry of that call under it, so pass one only to send the same message again
     * from another call (a channel adapter's redelivery, derived from the provider's message id).
     */
    idempotencyKey?: string;
}

/** How {@link ConversationResource.settled} waits for a turn answered `202`. */
export interface SettleOptions extends SendOptions, SettleTiming {}

/**
 * What a turn answered `202` settled as: its stored turn — its reply, how it settled, its `answer`, and
 * the challenge its session holds while it still holds it (`pending_confirmation`).
 */
export interface ConversationSettled {
    readonly turn: ConversationTurnRecord;
}

/** A turn answered `202`, settled: the `202` itself, and what it settled as. */
export interface ConversationSettledAnswer extends ConversationSettled {
    readonly accepted: ConversationTurnAccepted;
}

/**
 * What {@link ConversationResource.ask} answers: the turn's reply when it answered at once, or the
 * `202` and what it settled as when it was worked after the answer. `'turn' in answer` tells them apart; the replay of a turn already kept answers its turn alone (`ConversationSettled`).
 */
export type ConversationAsked = ConversationResponse | ConversationSettledAnswer | ConversationSettled;

export class ConversationResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Send a natural language message to the cognitive agent.
     *
     * Pass `{locale: 'es'}` to override the actor's
     * `preferences.language` JWT claim for *this turn only*. Useful for
     * preview/testing and for actors whose stored preference does not
     * match their current need. Omit for canonical server-side resolution
     * (JWT preferences.language → canonical).
     *
     * Once the turn has kept the message, it answers {@link ConversationTurnAccepted} (`202`) and
     * is worked after the answer: pass that to {@link ConversationResource.settled} to wait for the
     * reply (`isTurnAccepted` tells the two apart). A turn refused before it kept anything answers
     * at once, with its refusal.
     *
     * The send is keyed: a retry after a lost answer, the transport's or a caller's own, is answered
     * {@link ConversationTurnReplay} — the turn the first attempt kept, as it now stands — and runs no turn.
     */
    async send(request: ConversationRequest, options?: SendOptions): Promise<ConversationTurnAccepted | ConversationResponse | ConversationTurnReplay> {
        // POST /runtime/conversation/send returns a flat body directly
        // (no {success,data} envelope). Opt out of the
        // transport envelope-unwrap: a reply with only envelope-shaped keys
        // (e.g. {success, message}) would otherwise be misread as an envelope.
        return await this.client.post<ConversationTurnAccepted | ConversationResponse | ConversationTurnReplay>(appendLocale('/runtime/conversation/send', options), request, {
            operationId: 'runtimeConversationSend',
            // Absent, the transport mints the key, and keeps it for every attempt of this call.
            ...(options?.idempotencyKey !== undefined ? { headers: { 'Idempotency-Key': options.idempotencyKey } } : {}),
        });
    }

    /**
     * Send a message and answer when its turn has settled: `send`, then, when the turn answered `202`,
     * {@link ConversationResource.settled}. The way a caller that needs the reply before it goes on
     * (a script, a CLI, a channel adapter) sends a turn; an interactive client that can show the turn
     * as pending sends with `send` instead.
     */
    async ask(request: ConversationRequest, options?: SettleOptions): Promise<ConversationAsked> {
        const sent: SendOptions = {
            ...(options?.locale !== undefined ? { locale: options.locale } : {}),
            ...(options?.idempotencyKey !== undefined ? { idempotencyKey: options.idempotencyKey } : {}),
        };
        const answer = await this.send(request, sent);
        if (isTurnReplay(answer)) {
            // The turn the first attempt kept, already settled or still pending: waited for as an accepted one is.
            const { data } = answer;
            if (data.state !== 'pending') return { turn: data as ConversationTurnRecord };
            return await this.settled(data, options);
        }
        if (!isTurnAccepted(answer)) return answer;
        return { accepted: answer, ...(await this.settled(answer, options)) };
    }

    /**
     * Decide on the confirmation a turn left pending (`response.pending_confirmation`).
     *
     * This is the ONLY way a conversation satisfies a contract-required confirmation: `confirm`
     * carries out the write the confirmation paused (or resumes the paused flow), `decline`
     * cancels it. A message that says "yes" confirms nothing. The reply has the same shape as
     * `send`'s; a re-challenge (for example, after the confirmation expired) carries a new
     * `pending_confirmation`. A decision on anything but the pending one answers
     * `404 CONFIRMATION_NOT_PENDING`. Like `send`, a decision the turn kept answers
     * {@link ConversationTurnAccepted}, and its reply is read with {@link ConversationResource.settled}.
     */
    async confirm(id: string, request: ConfirmationDecisionRequest, options?: SendOptions): Promise<ConversationTurnAccepted | ConversationResponse> {
        // Flat body, like `send`: opt out of the envelope unwrap by naming the operation.
        return await this.client.post<ConversationTurnAccepted | ConversationResponse>(
            appendLocale(`/runtime/conversation/confirmations/${encodeURIComponent(id)}`, options),
            request,
            {
                operationId: 'runtimeConversationConfirm',
                ...(options?.idempotencyKey !== undefined ? { headers: { 'Idempotency-Key': options.idempotencyKey } } : {}),
            },
        );
    }

    /**
     * Clear a conversation session: its status becomes `cleared` and its
     * history is kept for audit.
     */
    async deleteSession(sessionKey: string): Promise<void> {
        await this.client.del(
            `/runtime/conversation/sessions/${encodeURIComponent(sessionKey)}`,
            { operationId: 'clearConversationSession' },
        );
    }

    /**
     * List past conversation sessions for the authenticated user.
     *
     * Returns a {@link PagePromise}: `await` it for the first page
     * (`ConversationSessionSummary[]` — unchanged), or `for await (… of …)` to
     * auto-paginate over every session. This endpoint has no `total`/cursor in
     * its wire shape, so iteration advances by page size and stops when a page
     * returns fewer items than the page size; when the session count is an exact
     * multiple of the page size, one extra request returns an empty page and
     * iteration then stops (no items missed or duplicated). Pass `{ signal }`
     * to cancel an in-flight page; `break` also stops further fetches.
     */
    sessions(
        params?: ConversationSessionListParams,
        options?: LocaleOptions & { signal?: AbortSignal },
    ): PagePromise<ConversationSessionListResponse, ConversationSessionSummary> {
        const buildPath = (offset?: number, limit?: number): string => {
            const query = new URLSearchParams();
            if (params?.channel_name) query.set('channel_name', params.channel_name);
            if (params?.status) query.set('status', params.status);
            if (params?.from) query.set('from', params.from);
            if (params?.to) query.set('to', params.to);
            if (limit !== undefined) query.set('limit', String(limit));
            if (offset !== undefined) query.set('offset', String(offset));
            if (options?.locale) query.set('locale', options.locale);

            const qs = query.toString();
            return qs ? `/runtime/conversation/sessions?${qs}` : '/runtime/conversation/sessions';
        };

        const signal = options?.signal;
        const fetchPage = (p: PageParams): Promise<ConversationSessionListResponse> => {
            const path = buildPath(p.offset, p.limit);
            return this.client.get<ConversationSessionListResponse>(path, undefined, { operationId: 'listConversationSessions', ...(signal ? { signal } : {}) });
        };

        return new PagePromise(
            fetchPage,
            bareArrayOffset<ConversationSessionSummary>(),
            {
                ...(params?.limit !== undefined ? { limit: params.limit } : {}),
                ...(params?.offset !== undefined ? { offset: params.offset } : {}),
            },
        );
    }

    /**
     * Get a conversation session with its full turn history.
     */
    async session(sessionKey: string, options?: LocaleOptions & { signal?: AbortSignal }): Promise<ConversationSessionDetailResponse> {
        const path = `/runtime/conversation/sessions/${encodeURIComponent(sessionKey)}`;
        const q = localeQueryOrUndefined(options);
        const signal = options?.signal;
        return await this.client.get<ConversationSessionDetailResponse>(path, q, { operationId: 'getConversationSession', ...(signal ? { signal } : {}) });
    }

    /**
     * Get one stored turn of a session: a person's words, or an assistant's reply and how it settled.
     */
    async turn(sessionKey: string, turnNumber: number, options?: LocaleOptions & { signal?: AbortSignal }): Promise<ConversationTurnRecord> {
        const path = `/runtime/conversation/sessions/${encodeURIComponent(sessionKey)}/turns/${turnNumber}`;
        const q = localeQueryOrUndefined(options);
        const signal = options?.signal;
        return await this.client.get<ConversationTurnRecord>(path, q, { operationId: 'getConversationTurn', ...(signal ? { signal } : {}) });
    }

    /**
     * Wait for a turn answered `202` to settle, and answer its stored turn — `answered`, with the
     * turn's `answer` whole (its `success`, `error`, `intent_type`, `ceiling`, a flow's `flow_steps`…; never `data`, whose values are sealed under their own keys) and the challenge
     * its session holds as `pending_confirmation`, or `failed` with the refusal's code as
     * `failure_code`.
     *
     * It waits on the settle's announcement: the event stream's `conversation.turn_created` of this
     * turn, and a (re)connect, after which it reads once to catch up, since the server replays nothing.
     * While the stream is down it reads every `intervalMs`, and while it is up at least every 30 s, since
     * a connection can die without saying so. Each read is its own short request
     * of the turn alone, so no single call has to outlast the turn. Giving up — the timeout, or the
     * signal — ends only this wait: the turn goes on, and settles in the session.
     */
    async settled(accepted: Pick<ConversationTurnAccepted, 'session_key' | 'turn_number'>, options?: SettleOptions): Promise<ConversationSettled> {
        const locale = options?.locale !== undefined ? { locale: options.locale } : {};
        const turn = await awaitSettled<ConversationTurnRecord>({
            sessionKey: accepted.session_key,
            turnNumber: accepted.turn_number,
            read: (signal) => this.turn(accepted.session_key, accepted.turn_number, { ...locale, ...(signal ? { signal } : {}) }),
            openStream: (handlers, streamOptions) => this.client.openEventStream('/runtime/events/stream', handlers, streamOptions),
        }, options);
        return { turn };
    }

    /**
     * Get actions (record mutations) linked to a conversation session.
     */
    async actions(sessionKey: string, options?: LocaleOptions): Promise<ConversationSessionActionsResponse> {
        const path = `/runtime/conversation/sessions/${encodeURIComponent(sessionKey)}/actions`;
        const q = localeQueryOrUndefined(options);
        return q
            ? await this.client.get<ConversationSessionActionsResponse>(path, q, { operationId: 'listConversationActions' })
            : await this.client.get<ConversationSessionActionsResponse>(path, undefined, { operationId: 'listConversationActions' });
    }
}
