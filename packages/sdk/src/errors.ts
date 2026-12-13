// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { ConfirmationChallenge, PendingPersonDecision } from './types/confirmation';
import type { RuleRefusal } from './types/rule-refusal';

/**
 * Base error class for all Zarel SDK errors. Its message is fixed text: a log may hold it. What a person
 * reads of a failure, a server's words included, is {@link thrownTextOf}.
 */
export class ZarelError extends Error {
    /** What a person reads beyond the fixed message, a server's words or a name: {@link thrownTextOf}. */
    readonly reason: string | undefined;

    constructor(message: string, options?: { readonly reason?: string }) {
        super(message);
        this.name = 'ZarelError';
        this.reason = options?.reason;
    }
}

/**
 * Thrown when the API returns a non-2xx response.
 * Contains the structured error envelope from the server.
 */
export class ZarelAPIError extends ZarelError {
    readonly status: number;
    readonly type: string;
    readonly code: string;
    /**
     * What the platform answered, for whoever asked: `error.message`, an OAuth `error_description`,
     * a sentence in `error`, a top-level `message`, or `HTTP <status>: <statusText>`
     * (`_internal/error-body.ts`). It may quote what the request supplied, so it is never `message`,
     * which a server relaying this error may write to its log. Read it through {@link thrownTextOf}.
     */
    declare readonly reason: string;
    readonly requestId: string | undefined;
    readonly field: string | undefined;
    /**
     * Non-standard top-level fields of the error body (everything except the
     * `error` envelope, and on a `{success:false}` body its `success`, `data` and
     * `message`). Lets endpoints attach structured recovery
     * data alongside the error — e.g. the contract-assistant apply 409
     * `contract_hash_mismatch` carries `reseeded_changeset_id` + `base`
     * so a client recovers the re-seeded handle without parsing prose.
     */
    readonly details: Readonly<Record<string, unknown>> | undefined;
    /**
     * The confirmation challenge from a `409 confirmation_required` — every
     * `confirm` guard that paused this write plus the ONE consent token bound to
     * the whole set.
     *
     * Its own field rather than part of `details` because it rides INSIDE the
     * `error` envelope, which `details` deliberately excludes. Present only when
     * the server sent a complete challenge; a caller that renders every
     * `guards[]` prompt and re-sends the IDENTICAL request with
     * `confirmationToken: challenge.token` proceeds.
     */
    readonly confirmation: ConfirmationChallenge | undefined;
    /**
     * The write held for a person, from a `409 pending_person_decision`: the answer to an API
     * key, which is given no token. A person decides it; no retry of the caller's completes it.
     */
    readonly pendingDecision: PendingPersonDecision | undefined;
    /**
     * The rule that refused the write, from a `422 validation_violation`, with its words. A
     * client branches on `violation.rule_name`, never on the words, which are the caller's locale's.
     */
    readonly violation: RuleRefusal | undefined;

    constructor(
        status: number,
        type: string,
        code: string,
        reason: string,
        requestId?: string,
        field?: string,
        details?: Readonly<Record<string, unknown>>,
        confirmation?: ConfirmationChallenge,
        pendingDecision?: PendingPersonDecision,
        violation?: RuleRefusal,
    ) {
        super('The Zarel API refused the request', { reason });
        this.name = 'ZarelAPIError';
        this.status = status;
        this.type = type;
        this.code = code;
        this.requestId = requestId;
        this.field = field;
        this.details = details;
        this.confirmation = confirmation;
        this.pendingDecision = pendingDecision;
        this.violation = violation;
    }
}

/**
 * Discriminator for `ZarelAuthError.code`:
 *   - `'unauthorized'` — server returned 401.
 *   - `'runtime_token_missing'` — `client.runtime.*` invoked without `runtimeToken`.
 *   - `'contract_token_missing'` — `client.contract.*` invoked without `contractToken`.
 *   - `'mcp_token_missing'` — `client.runtime.mcp` invoked without `mcpToken`.
 *   - `'platform_token_missing'` — `client.platform.*` invoked without `platformToken` or `platformApiKey`.
 *
 * The four `_missing` codes are raised by the SDK before any network I/O;
 * `'unauthorized'` is raised by `FetchClient` on a server 401. Consumers
 * MUST branch on `code`, never on text.
 */
export type ZarelAuthErrorCode =
    | 'unauthorized'
    | 'runtime_token_missing'
    | 'contract_token_missing'
    | 'mcp_token_missing'
    | 'platform_token_missing';

/** The one sentence of each {@link ZarelAuthErrorCode}. */
const AUTH_ERROR_MESSAGE = {
    unauthorized: 'The Zarel API refused the credential',
    runtime_token_missing: 'runtime token not configured — pass runtimeToken or runtimeApiKey to the Zarel constructor',
    contract_token_missing: 'contract token not configured — pass contractToken or contractApiKey to the Zarel constructor',
    mcp_token_missing: 'mcp token not configured — pass mcpToken to the Zarel constructor',
    platform_token_missing: 'platform token not configured — pass platformToken or platformApiKey to the Zarel constructor',
} as const satisfies Record<ZarelAuthErrorCode, string>;

/**
 * Thrown when authentication fails (missing token, expired, invalid)
 * or when a namespace method is invoked without its plane token configured.
 */
export class ZarelAuthError extends ZarelError {
    readonly code: ZarelAuthErrorCode;

    /** `reason`: what the server answered with its 401, when it answered. */
    constructor(code: ZarelAuthErrorCode, reason?: string) {
        super(AUTH_ERROR_MESSAGE[code], { reason });
        this.name = 'ZarelAuthError';
        this.code = code;
    }
}

/**
 * Thrown when a request times out.
 */
export class ZarelTimeoutError extends ZarelError {
    readonly timeoutMs: number;

    constructor(timeoutMs: number) {
        super('The request timed out');
        this.name = 'ZarelTimeoutError';
        this.timeoutMs = timeoutMs;
    }
}

/**
 * The text a person reads of a thrown value, at the network edge that shows it: the `reason` it carries — a
 * server's words — or else its message. Read by shape and not by class, because a bundle can hold two
 * copies of this module. Never written to a log, where the error itself goes: a `reason` may quote what
 * the request supplied.
 */
export function thrownTextOf(value: unknown): string {
    if (typeof value !== 'object' || value === null) return String(value);
    const { reason, message } = value as { readonly reason?: unknown; readonly message?: unknown };
    if (typeof reason === 'string' && reason !== '') return reason;
    return typeof message === 'string' ? message : 'An unknown failure';
}
