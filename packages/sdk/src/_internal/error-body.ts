// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The one reader of an error body, and the one construction of the `ZarelAPIError` it describes.
 *
 * Every member of a `ZarelAPIError` the body does not carry falls back to the caller's value, so
 * its `type`, `code` and `reason` are never the `undefined` their types deny. A body's
 * `error` comes in the shapes the platform publishes or actually sends:
 * - the canonical envelope `{type, code, message, request_id?, field?}`, each member kept only
 *   when it is a non-empty string — except `code`, which a JSON-RPC error on the MCP route carries
 *   as an integer (`-32600`), kept as its decimal text;
 * - an OAuth error, `{error: "<code>", error_description?}` (RFC 6749 §5.2, RFC 6750 §3) — the MCP
 *   route's published `401` — whose token IS the code and whose description is the message;
 * - a sentence in `error` (mcp-server's `403` and `405`), which is a message and names no code;
 * - anything else (absent, an array, `null`), which says nothing.
 * A top-level `message` is the message when the envelope carries none.
 */
import { ZarelAPIError } from '../errors';
import type { ErrorBody } from '../types/platform';
import { parseConfirmationChallenge, parsePendingPersonDecision } from './confirmation';
import { parseRuleRefusal } from './rule-refusal';

type ErrorEnvelope = Partial<ErrorBody['error']>;

/** An OAuth error code is a token: printable ASCII with no space. A sentence is not one. */
const TOKEN = /^[\x21-\x7E]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
    return typeof value === 'string' && value !== '' ? value : undefined;
}

/** A parsed JSON body as the object it must be to say anything, or an empty one. */
export function errorBodyOf(raw: unknown): Record<string, unknown> {
    return isRecord(raw) ? raw : {};
}

/** What a body's `error` says, each member only when the wire carries it in a usable form. */
export function errorEnvelopeOf(body: Record<string, unknown>): ErrorEnvelope {
    const { error } = body;
    const envelope: ErrorEnvelope = {};
    if (typeof error === 'string') {
        const said = text(error);
        if (said !== undefined && TOKEN.test(said)) envelope.code = said;
        const message = text(body.error_description) ?? (envelope.code === undefined ? said : undefined);
        if (message !== undefined) envelope.message = message;
    } else if (isRecord(error)) {
        for (const key of ['type', 'code', 'message', 'request_id', 'field'] as const) {
            const member = text(error[key]);
            if (member !== undefined) envelope[key] = member;
        }
        if (Number.isInteger(error.code)) envelope.code = String(error.code);
    }
    const message = envelope.message ?? text(body.message);
    if (message !== undefined) envelope.message = message;
    return envelope;
}

/**
 * The `ZarelAPIError` a body describes. `details` is every top-level key but the ones the envelope
 * itself occupies (`envelopeKeys`) — e.g. the assistant apply 409's `reseeded_changeset_id` /
 * `base`, or an OAuth refusal's `error_description` — and undefined when nothing is left.
 * The confirmation challenge rides INSIDE the `error` envelope, so it is surfaced as its own typed
 * field, as a held write's pending decision is, each parsed fail-closed: an incomplete challenge degrades to an ordinary API error rather than
 * promising a retry the client cannot make.
 */
export function apiErrorOf(
    status: number,
    body: Record<string, unknown>,
    fallback: { readonly message: string; readonly requestId: string | undefined },
    envelopeKeys: ReadonlySet<string>,
): ZarelAPIError {
    const error = errorEnvelopeOf(body);
    const details: Record<string, unknown> = {};
    for (const key of Object.keys(body)) {
        if (!envelopeKeys.has(key)) details[key] = (Object.prototype.hasOwnProperty.call(body, key) ? body[key] : undefined);
    }
    const confirmation = isRecord(body.error) ? parseConfirmationChallenge(body.error.confirmation) : undefined;
    const pendingDecision = isRecord(body.error) ? parsePendingPersonDecision(body.error.pending_decision) : undefined;
    const violation = isRecord(body.error) ? parseRuleRefusal(body.error.violation) : undefined;
    return new ZarelAPIError(
        status,
        error.type ?? 'unknown',
        error.code ?? 'UNKNOWN',
        error.message ?? fallback.message,
        error.request_id ?? fallback.requestId,
        error.field,
        Object.keys(details).length > 0 ? details : undefined,
        confirmation,
        pendingDecision,
        violation,
    );
}
