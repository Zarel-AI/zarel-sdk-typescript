// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { type FetchClient, localeQueryOrUndefined } from '../_internal/fetch-client';
import { ifMatch } from '../_internal/if-match';
import type { LocaleOptions } from '../types/locale';
import type {
    GrantCreatePayload,
    GrantQualifiersConfigPayload,
    GrantQualifiersLlmServicesPayload,
    GrantQualifiersRecordsPayload,
    GrantQualifiersRuntimePayload,
    GrantStatementConfigPayload,
    GrantStatementFlowsPayload,
    GrantStatementLlmServicesPayload,
    GrantStatementMcpPayload,
    GrantStatementRecordsPayload,
    GrantStatementRuntimePayload,
} from '../generated';
import { DRAFT_READ_HEADER } from '../contract/drafts';
import { ZarelAPIError } from '../errors';
import { authorizationOperationSuffix, authorizationPublishedPath } from './authorization-operation-ids';

/**
 * The authorization surface.
 *
 * The HTTP surface is one path-addressed resource, so the SDK is one resource too.
 *
 * The on-path is NOT passed through `encodeURIComponent`: it travels as real path
 * segments, and an encoded `%2F` is decoded by the server before routing. A section or a
 * runtime resource is spelled in the URL as the server publishes it (`mcp_servers` at
 * `mcp-servers`, `credentials/llm_service` at `credentials/llm-service`); the caller always
 * passes the on-path as the contract writes it.
 * `{role}` is encoded: it is a single segment and a user-supplied value.
 */

/**
 * A grant statement: one action and the qualifiers it takes (`fields`, `scope`, `when`, `providers`).
 *
 * DERIVED from the published grant schemas, so the action vocabulary is closed: a misspelled
 * action does not type-check.
 *
 * A UNION OF THE FAMILIES rather than a per-family type, because `put`/`patch` take the
 * on-path as a `string` that the caller computes, and a type cannot narrow on a value it has
 * not seen. So this closes the ACTION vocabulary; which family an on-path admits is decided by
 * the server.
 */
export type AuthorizationStatement =
    | GrantStatementConfigPayload
    | GrantStatementRecordsPayload
    | GrantStatementFlowsPayload
    | GrantStatementLlmServicesPayload
    | GrantStatementMcpPayload
    | GrantStatementRuntimePayload;

/**
 * The `POST` body — one published branch per family, so the DOCUMENT states which actions pair
 * with which on-path and refuses a body that mixes them.
 *
 * TYPESCRIPT DOES NOT FOLLOW THE PAIRING: `{on: 'entities', actions: [{ create: {} }]}` compiles.
 * The config branch pins `on` to the `ContractSectionName` enum and each runtime branch to the paths of the
 * resources that admit its verbs; the four operational branches publish it as a `pattern`, which openapi-typescript renders as a
 * bare `string` — so a mismatched body fails the config branch and is then admitted by the records
 * one. The rule is
 * enforced by the server, not by the caller's compiler; `authorization-statement-typing.test.ts`
 * pins this behaviour.
 *
 * What the type DOES close is the statement vocabulary — see {@link AuthorizationStatement}.
 */
export type AuthorizationGrantCreate = GrantCreatePayload;

/**
 * The published qualifier bag of each family. The `mcp` and `flows` families' are empty (`execute` and
 * a flow grant take no qualifier), so they contribute no key, and as `Record<string, never>` their index
 * signature would swallow every other family's keys here; they are left out for that reason.
 */
type QualifierBag =
    | GrantQualifiersConfigPayload
    | GrantQualifiersRecordsPayload
    | GrantQualifiersLlmServicesPayload
    | GrantQualifiersRuntimePayload;

type KeyOfAny<U> = U extends unknown ? keyof U : never;
type ValueAt<U, K extends PropertyKey> = U extends unknown ? (K extends keyof U ? Exclude<U[K], undefined> : never) : never;

/**
 * Every qualifier any family admits, each typed as the UNION of what the families publish for it —
 * the read type a caller holding a statement of unknown family actually has. Derived, not restated.
 *
 * Not an intersection of the bags: a qualifier one family publishes and another does not would be
 * `never` there, so no family's bag would inhabit it.
 */
export type AuthorizationQualifiers = {
    [K in KeyOfAny<QualifierBag>]?: ValueAt<QualifierBag, K>;
};

/**
 * The qualifiers a statement names.
 *
 * `Object.values(statement)[0]` does not keep its type: the object arm of each closed
 * per-family type is `{use?: Q}`, which does not match `Object.values`' index-signature
 * overload, so it falls through to the `{}` one and returns `any[]`. This helper reads the
 * qualifier bag with its type intact, so no call site needs a cast (a cast would silence the
 * `any` instead of removing it).
 */
export function grantQualifiers(
    statement: AuthorizationStatement,
): AuthorizationQualifiers | undefined {
    const values = Object.values(statement as Record<string, AuthorizationQualifiers | undefined>);
    return values[0];
}

/** The permissions a role holds on one on-path — the addressable unit. */
export interface AuthorizationGrant {
    /** e.g. `entities`, `channels`, `records/orders`, `llm/services/primary`, `audit/traces`, `system`. */
    readonly on: string;
    readonly actions: ReadonlyArray<AuthorizationStatement>;
    /**
     * What every `put`, `patch`, `del` and `removeActions` of this grant states: the version the
     * write was computed from. Opaque, and compared for equality only.
     */
    readonly version: string;
}

/** What a removal that leaves no action answers: the grant is gone, so it has no version. */
export interface RemovedGrantActions {
    readonly on: string;
    readonly actions: ReadonlyArray<AuthorizationStatement>;
    readonly version?: string;
}

/**
 * The write one edit of a grant comes to, decided from the grant as it stands. `null`: the grant
 * already says what the caller wants, and nothing is sent.
 */
export type GrantEdit =
    | { readonly kind: 'create'; readonly grant: AuthorizationGrantCreate }
    | { readonly kind: 'patch'; readonly actions: ReadonlyArray<AuthorizationStatement> }
    | { readonly kind: 'removeActions'; readonly actions: ReadonlyArray<string> }
    | { readonly kind: 'delete' };

/**
 * How many times {@link AuthorizationResource.edit} reads and writes before it answers what the last
 * write was refused with: the bound a record's own writers keep (`data-access` §16).
 */
export const GRANT_EDIT_ATTEMPTS = 3;

/**
 * A write another writer got ahead of: the grant moved (412) or went (404) under an edit, or appeared
 * under a create (409 `CONFLICT`), since it was read. No other refusal is cured by reading the grant
 * again: a draft's own 409s (`draft_stale`, `draft_changed`) are about the draft, and a create's 404
 * names a target that does not exist.
 */
const lostToAnotherWriter = (error: unknown, write: GrantEdit): boolean => {
    if (!(error instanceof ZarelAPIError)) return false;
    return write.kind === 'create'
        ? error.status === 409 && error.code === 'CONFLICT'
        : error.status === 412 || error.status === 404;
};

/** A role's complete grant set. */
export interface RoleAuthorization {
    readonly role: string;
    readonly grants: ReadonlyArray<AuthorizationGrant>;
}

/** Every role's grant set, as one read answers it. A role that holds no grant is not listed. */
export interface AuthorizationOfRoles {
    readonly roles: ReadonlyArray<RoleAuthorization>;
}

/**
 * Authorization grants, addressed the way the contract declares them:
 * `/contract/authorization/{role}/<on-path>`.
 */
export class AuthorizationResource {
    constructor(private readonly client: FetchClient) {}

    private base(role: string): string {
        return `/contract/authorization/${encodeURIComponent(role)}`;
    }

    /** The on-path is a PATH, not a value to encode — that is the whole point. */
    private item(role: string, onPath: string): string {
        return `${this.base(role)}/${authorizationPublishedPath(onPath)}`;
    }

    private op(verb: 'get' | 'put' | 'patch' | 'delete', onPath: string): string {
        return `${verb}Grant${authorizationOperationSuffix(onPath)}`;
    }

    /** Every grant of every role, in one request whatever the number of roles. */
    async listAll(options?: LocaleOptions): Promise<AuthorizationOfRoles> {
        return await this.client.get<AuthorizationOfRoles>(
            '/contract/authorization',
            localeQueryOrUndefined(options),
            { operationId: 'listAuthorizationGrants' },
        );
    }

    /** Every grant a role holds, in canonical order. */
    async list(role: string, options?: LocaleOptions): Promise<RoleAuthorization> {
        return await this.client.get<RoleAuthorization>(
            this.base(role),
            localeQueryOrUndefined(options),
            { operationId: 'listRoleGrants' },
        );
    }

    /** Read one grant. */
    async get(role: string, onPath: string, options?: LocaleOptions): Promise<AuthorizationGrant> {
        return await this.client.get<AuthorizationGrant>(
            this.item(role, onPath),
            localeQueryOrUndefined(options),
            { operationId: this.op('get', onPath) },
        );
    }

    /** Create a grant, the one write that states no version. Rejects with 409 when one already exists on that on-path. */
    async create(role: string, grant: AuthorizationGrantCreate): Promise<AuthorizationGrant> {
        return await this.client.post<AuthorizationGrant>(this.base(role), grant, { operationId: 'createRoleGrant' });
    }

    /** Replace a grant at the version read. Rejects with 412 when it moved, and 404 when there is none: {@link create} makes one. */
    async put(role: string, onPath: string, actions: ReadonlyArray<AuthorizationStatement>, version: string): Promise<AuthorizationGrant> {
        return await this.client.put<AuthorizationGrant>(
            this.item(role, onPath), { actions }, { operationId: this.op('put', onPath), headers: ifMatch(version) },
        );
    }

    /**
     * Merge actions into a grant at the version read — adds or re-attenuates, never drops. An
     * action's statement is replaced whole, so send it as read with your change applied.
     */
    async patch(role: string, onPath: string, actions: ReadonlyArray<AuthorizationStatement>, version: string): Promise<AuthorizationGrant> {
        return await this.client.patch<AuthorizationGrant>(
            this.item(role, onPath), { actions }, { operationId: this.op('patch', onPath), headers: ifMatch(version) },
        );
    }

    /** Remove a grant entirely, at the version read. */
    async del(role: string, onPath: string, version: string): Promise<{ readonly message: string }> {
        return await this.client.del<{ readonly message: string }>(
            this.item(role, onPath), { operationId: this.op('delete', onPath), headers: ifMatch(version) },
        );
    }

    /**
     * Remove these actions from a grant at the version read, and keep the rest. Answers what remains;
     * an empty `actions` means the grant is gone. A grant that does not exist rejects with 404.
     *
     * An empty list is refused before any request: it would send no `actions` at all, and the bare
     * DELETE that leaves removes the whole grant — use {@link del} to mean that.
     */
    async removeActions(role: string, onPath: string, actions: ReadonlyArray<string>, version: string): Promise<RemovedGrantActions> {
        if (actions.length === 0) {
            throw new TypeError('removeActions needs at least one action; del() removes the whole grant');
        }
        return await this.client.del<RemovedGrantActions>(
            this.item(role, onPath), { operationId: this.op('delete', onPath), headers: ifMatch(version) }, { actions: [...actions] },
        );
    }

    /**
     * Apply one change to a grant so that no other writer's is lost: read the grant, decide the write
     * from what it holds, send it at that version, and when another writer got ahead, read it again
     * and decide again (`data-access` §16). So `decide` states the caller's INTENT over what it is
     * handed, and is called once per attempt; it never replaces what it did not see.
     *
     * The read goes through the caller's draft, because that is what the write will be replayed over:
     * a grant write edits the caller's draft, and a live read would name a version an edit in the
     * draft has already moved past, on every attempt.
     *
     * Answers whether anything was written. After {@link GRANT_EDIT_ATTEMPTS} it rejects with what the
     * last write was refused with, and the caller may try again.
     */
    async edit(role: string, onPath: string, decide: (current: AuthorizationGrant | null) => GrantEdit | null): Promise<{ readonly wrote: boolean }> {
        for (let attempt = 1; ; attempt++) {
            const current = await this.readThroughDraft(role, onPath);
            const write = decide(current);
            if (write === null) return { wrote: false };
            try {
                await this.send(role, onPath, write, current);
                return { wrote: true };
            } catch (error) {
                if (attempt >= GRANT_EDIT_ATTEMPTS || !lostToAnotherWriter(error, write)) throw error;
            }
        }
    }

    /** The grant as the caller's draft would leave it, or `null` for none. */
    private async readThroughDraft(role: string, onPath: string): Promise<AuthorizationGrant | null> {
        try {
            return await this.client.get<AuthorizationGrant>(this.item(role, onPath), undefined, {
                operationId: this.op('get', onPath),
                headers: { [DRAFT_READ_HEADER.name]: DRAFT_READ_HEADER.value },
            });
        } catch (error) {
            if (error instanceof ZarelAPIError && error.status === 404) return null;
            throw error;
        }
    }

    private async send(role: string, onPath: string, write: GrantEdit, current: AuthorizationGrant | null): Promise<void> {
        if (write.kind === 'create') {
            await this.create(role, write.grant);
            return;
        }
        if (current === null) throw new TypeError(`'${write.kind}' edits a grant, and '${role}' holds none on '${onPath}'`);
        if (write.kind === 'patch') await this.patch(role, onPath, write.actions, current.version);
        else if (write.kind === 'removeActions') await this.removeActions(role, onPath, write.actions, current.version);
        else await this.del(role, onPath, current.version);
    }
}
