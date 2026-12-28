// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The tenant's credentials, of every kind, through one resource.
 *
 * `list()` is the credential catalogue: every credential the tenant's published contract needs, of every kind the
 * runtime serves, and every one it holds for a declaration that is gone. Each slot says what a write of it takes (each
 * field's name, whether it is a secret, whether it may be left out) or the code that write would be refused with, read
 * from the same declaration the write is judged by.
 *
 * `put(kind, name, body)` and `delete(kind, name)` are the one way a credential is written: the credential
 * door, `PUT` / `DELETE /runtime/credentials/{kind}/{name}`. The body is the credential as the slot's `fields` name it,
 * sent as is, so a client that renders the catalogue writes a kind it has never heard of. The secret is write-only: the
 * answer is the credential masked, and no read ever returns it.
 *
 * Authorization: per kind, `read` on `credentials/<kind>` for the catalogue and `update` on it for a write; a caller
 * who holds `read` on no kind gets an empty list, and one without `update` a 404 on a write.
 */

import type { FetchClient } from '../_internal/fetch-client';
import type { components } from '../generated/runtime';

type Schemas = components['schemas'];

/** One credential slot: its kind, its declaration, what a write takes or why it cannot be written, and what is stored. */
export type CredentialSlot = Schemas['CredentialSlot'];
/** One field of a credential write's body. */
export type CredentialBodyField = Schemas['CredentialBodyField'];
/** A credential kind, as a slot names it and the door takes it. */
export type CredentialKind = Schemas['CredentialKind'];

/** What a write of each kind sends, and what it answers: the published body and masked credential of that kind. */
export interface CredentialWriteShapes {
    llm_service: { body: Schemas['CredentialWriteBody']; credential: Schemas['LlmCredentialMetadata'] };
    embedding_service: { body: Schemas['CredentialWriteBody']; credential: Schemas['EmbeddingCredentialMetadata'] };
    mcp_server: { body: Schemas['McpCredentialWriteBody']; credential: Schemas['McpCredentialMetadata'] };
    identity_upstream: { body: Schemas['IdentityUpstreamCredentialWriteBody']; credential: Schemas['IdentityUpstreamCredentialMetadata'] };
    channel: { body: Schemas['ChannelCredentialWriteBody']; credential: Schemas['ChannelCredential'] };
    payment_service: { body: Schemas['PaymentCredentialWriteBody']; credential: Schemas['PaymentCredential'] };
}

/**
 * A kind the document publishes and {@link CredentialWriteShapes} does not state fails this build, naming the kind:
 * the generated `CredentialKind` moves with the document, so a new kind cannot reach a caller untyped.
 */
type UnstatedKind = Exclude<CredentialKind, keyof CredentialWriteShapes>;
const everyKindIsStated: [UnstatedKind] extends [never] ? true : UnstatedKind = true;
void everyKindIsStated;

/** The body a write of `K` takes. */
export type CredentialBodyOf<K extends CredentialKind> = CredentialWriteShapes[K]['body'];
/** The credential a write of `K` answers, masked. */
export type CredentialOf<K extends CredentialKind> = CredentialWriteShapes[K]['credential'];

const doorPath = (kind: CredentialKind, name: string): string => `/runtime/credentials/${encodeURIComponent(kind)}/${encodeURIComponent(name)}`;

export class CredentialsResource {
    constructor(private readonly client: FetchClient) {}

    /** Every credential slot of the tenant, in declaration order per kind, then the stored credentials whose declaration is gone. */
    async list(): Promise<CredentialSlot[]> {
        return await this.client.get<CredentialSlot[]>('/runtime/credentials', undefined, { operationId: 'listCredentialSlots' });
    }

    /**
     * Set / replace the credential of the declaration `name` of `kind`: an idempotent upsert, judged as the kind judges
     * it (`INVALID_CREDENTIAL`, the kind's unknown-declaration code, `PROVIDER_NOT_ALLOWED`, …). Answers the credential
     * masked, or `null` when a retry under its `Idempotency-Key` finds it already removed.
     */
    async put<K extends CredentialKind>(kind: K, name: string, body: CredentialBodyOf<K>): Promise<CredentialOf<K> | null> {
        return await this.client.put<CredentialOf<K> | null>(doorPath(kind, name), body, { operationId: 'setCredential' });
    }

    /**
     * Remove the credential of the declaration `name` of `kind`: its secret is wiped. An LLM service's is refused
     * `409 CREDENTIAL_IN_USE` while a conversation pinned to the service was used in the last 30 minutes.
     */
    async delete(kind: CredentialKind, name: string): Promise<void> {
        await this.client.del(doorPath(kind, name), { operationId: 'deleteCredential' });
    }
}
