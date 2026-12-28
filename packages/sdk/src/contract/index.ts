// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// Contract plane namespace.
//
// Resources here target `{tenant}.admin.zarel.ai/v1` with `contractToken`
// (JWT class 'contract'). Composed as wrappers over the Resource classes
// under ../resources/*; the wrappers change how a call is reached, not what
// it sends.
//
// Plane token guard: the FetchClient bound to this namespace has
// `requireTokenCode: 'contract_token_missing'`, so every call throws
// ZarelAuthError before network I/O when contractToken is absent.

import type { FetchClient } from '../_internal/fetch-client';
import { SpecResource } from '../resources/contracts';
import { EntitiesResource } from '../resources/entities';
import { RolesResource } from '../resources/roles';
import { AuthorizationResource } from '../resources/authorization';
import { AuthorizationCeilingResource } from '../resources/authorization-ceiling';
import { CapabilitiesResource } from './capabilities';
import { ConstraintsResource } from './constraints';
import { SchemasResource } from './schemas';
import { MetadataResource } from './metadata';
import { ContractEventsResource } from './events';
import { ContractAgentRoots } from './roots';
import { batchOf, type BatchRequest, type BatchResult } from './batch';
import { DraftsResource } from './drafts';
import { PublicationsResource } from './publications';
import { ContractActionsResource } from './actions';
import { ContractFlowsResource } from './flows';
import { AssistantResource } from './assistant';
import { ContractIdentityResource } from './api-keys';

// ── Composite sub-namespaces (idiomatic taxonomy) ──────────────────────

class ContractSpecDryRun {
    constructor(private readonly _c: SpecResource) {}
    submit = (...args: Parameters<SpecResource['dryRun']>): ReturnType<SpecResource['dryRun']> =>
        this._c.dryRun(...args);
    get = (...args: Parameters<SpecResource['dryRunReport']>): ReturnType<SpecResource['dryRunReport']> =>
        this._c.dryRunReport(...args);
    cancel = (...args: Parameters<SpecResource['dryRunCancel']>): ReturnType<SpecResource['dryRunCancel']> =>
        this._c.dryRunCancel(...args);
}

class ContractSpecSnapshot {
    constructor(private readonly _c: SpecResource) {}
    get = (...args: Parameters<SpecResource['snapshot']>): ReturnType<SpecResource['snapshot']> =>
        this._c.snapshot(...args);
    localeCoverage = (...args: Parameters<SpecResource['snapshotLocaleCoverage']>): ReturnType<SpecResource['snapshotLocaleCoverage']> =>
        this._c.snapshotLocaleCoverage(...args);
    semanticDiff = (...args: Parameters<SpecResource['snapshotSemanticDiff']>): ReturnType<SpecResource['snapshotSemanticDiff']> =>
        this._c.snapshotSemanticDiff(...args);
}

class ContractSpec {
    readonly dryRun: ContractSpecDryRun;
    readonly snapshot: ContractSpecSnapshot;
    private readonly _c: SpecResource;
    constructor(client: FetchClient) {
        this._c = new SpecResource(client);
        this.dryRun = new ContractSpecDryRun(this._c);
        this.snapshot = new ContractSpecSnapshot(this._c);
    }
    publish = (...args: Parameters<SpecResource['publish']>): ReturnType<SpecResource['publish']> => this._c.publish(...args);
    publishSemantics = (...args: Parameters<SpecResource['publishSemantics']>): ReturnType<SpecResource['publishSemantics']> => this._c.publishSemantics(...args);
    diff = (...args: Parameters<SpecResource['diff']>): ReturnType<SpecResource['diff']> => this._c.diff(...args);
    apply = (...args: Parameters<SpecResource['apply']>): ReturnType<SpecResource['apply']> => this._c.apply(...args);
    export = (...args: Parameters<SpecResource['export']>): ReturnType<SpecResource['export']> => this._c.export(...args);
    copySources = (...args: Parameters<SpecResource['copySources']>): ReturnType<SpecResource['copySources']> => this._c.copySources(...args);
    copySource = (...args: Parameters<SpecResource['copySource']>): ReturnType<SpecResource['copySource']> => this._c.copySource(...args);
}

class ContractFieldTransitions {
    constructor(
        private readonly _e: EntitiesResource,
        private readonly _entityName: string,
        private readonly _fieldName: string,
    ) {}
    list = (options?: Parameters<EntitiesResource['listFieldTransitions']>[2]): ReturnType<EntitiesResource['listFieldTransitions']> =>
        this._e.listFieldTransitions(this._entityName, this._fieldName, options);
    get = (name: string, options?: Parameters<EntitiesResource['getFieldTransition']>[3]): ReturnType<EntitiesResource['getFieldTransition']> =>
        this._e.getFieldTransition(this._entityName, this._fieldName, name, options);
    create = (input: Parameters<EntitiesResource['createFieldTransition']>[2]): ReturnType<EntitiesResource['createFieldTransition']> =>
        this._e.createFieldTransition(this._entityName, this._fieldName, input);
    put = (name: string, input: Parameters<EntitiesResource['replaceFieldTransition']>[3]): ReturnType<EntitiesResource['replaceFieldTransition']> =>
        this._e.replaceFieldTransition(this._entityName, this._fieldName, name, input);
    patch = (name: string, patch: Parameters<EntitiesResource['patchFieldTransition']>[3]): ReturnType<EntitiesResource['patchFieldTransition']> =>
        this._e.patchFieldTransition(this._entityName, this._fieldName, name, patch);
    delete = (name: string): ReturnType<EntitiesResource['deleteFieldTransition']> =>
        this._e.deleteFieldTransition(this._entityName, this._fieldName, name);
}

class ContractEntityFields {
    constructor(private readonly _e: EntitiesResource, private readonly _entityName: string) {}
    list = (options?: Parameters<EntitiesResource['listFields']>[1]): ReturnType<EntitiesResource['listFields']> => this._e.listFields(this._entityName, options);
    get = (fieldName: string, options?: Parameters<EntitiesResource['getField']>[2]): ReturnType<EntitiesResource['getField']> =>
        this._e.getField(this._entityName, fieldName, options);
    create = (field: Parameters<EntitiesResource['addField']>[1]): ReturnType<EntitiesResource['addField']> => this._e.addField(this._entityName, field);
    put = (fieldName: string, field: Parameters<EntitiesResource['replaceField']>[2]): ReturnType<EntitiesResource['replaceField']> =>
        this._e.replaceField(this._entityName, fieldName, field);
    patch = (fieldName: string, update: Parameters<EntitiesResource['updateField']>[2]): ReturnType<EntitiesResource['updateField']> =>
        this._e.updateField(this._entityName, fieldName, update);
    delete = (fieldName: string): ReturnType<EntitiesResource['deleteField']> => this._e.deleteField(this._entityName, fieldName);
    // Sub-resource for a field's state transitions, addressed by its name (`<from>-><to>`).
    transitions = (fieldName: string): ContractFieldTransitions =>
        new ContractFieldTransitions(this._e, this._entityName, fieldName);
}

class ContractEntities {
    private readonly _e: EntitiesResource;
    constructor(client: FetchClient) {
        this._e = new EntitiesResource(client);
    }
    list = (...args: Parameters<EntitiesResource['list']>): ReturnType<EntitiesResource['list']> => this._e.list(...args);
    get = (...args: Parameters<EntitiesResource['get']>): ReturnType<EntitiesResource['get']> => this._e.get(...args);
    create = (...args: Parameters<EntitiesResource['create']>): ReturnType<EntitiesResource['create']> => this._e.create(...args);
    put = (...args: Parameters<EntitiesResource['replace']>): ReturnType<EntitiesResource['replace']> => this._e.replace(...args);
    patch = (...args: Parameters<EntitiesResource['update']>): ReturnType<EntitiesResource['update']> => this._e.update(...args);
    delete = (...args: Parameters<EntitiesResource['delete']>): ReturnType<EntitiesResource['delete']> => this._e.delete(...args);
    // Sub-resource for fields-of-an-entity. Built per-call so consumers
    // can write `client.contract.entities.fields('orders').create({...})`.
    fields = (entityName: string): ContractEntityFields => new ContractEntityFields(this._e, entityName);
}

/**
 * `client.contract.authorization.*` — one resource for the whole surface.
 *
 * The HTTP surface is not partitioned by plane and family, so neither is the SDK:
 * grants are addressed by `(role, on-path)` regardless of family.
 */
class ContractAuthorization extends AuthorizationResource {
    /** Read-only owner/ceiling envelope introspection. */
    readonly ceiling: AuthorizationCeilingResource;
    constructor(client: FetchClient) {
        super(client);
        this.ceiling = new AuthorizationCeilingResource(client);
    }
}

// ── Top-level ContractNamespace ────────────────────────────────────────

export class ContractNamespace {
    readonly spec: ContractSpec;
    readonly entities: ContractEntities;
    readonly roles: RolesResource;
    readonly authorization: ContractAuthorization;
    readonly metadata: MetadataResource;
    readonly capabilities: CapabilitiesResource;
    readonly schemas: SchemasResource;
    readonly constraints: ConstraintsResource;
    readonly events: ContractEventsResource;
    // The contract roots, hoisted onto the contract namespace itself. There is no
    // `client.contract.runtime`: there is no `runtime:` section for it to mirror.
    readonly llm: ContractAgentRoots['llm'];
    readonly treatment: ContractAgentRoots['treatment'];
    readonly channels: ContractAgentRoots['channels'];
    readonly mcpServers: ContractAgentRoots['mcpServers'];
    readonly timezone: ContractAgentRoots['timezone'];
    readonly labels: ContractAgentRoots['labels'];
    readonly locales: ContractAgentRoots['locales'];
    readonly schedules: ContractAgentRoots['schedules'];
    /** `POST /contract/batch`: up to 50 operations, answered whole — or waiting for approval (`202`). */
    readonly batch: (request: BatchRequest) => Promise<BatchResult>;
    /** The caller's draft: what granular writes edit, and only publishing moves the contract. */
    readonly drafts: DraftsResource;
    /** Every publication of the contract; one that waits for approval is approved, rejected or withdrawn here. */
    readonly publications: PublicationsResource;
    readonly actions: ContractActionsResource;
    readonly flows: ContractFlowsResource;
    /** Conversational contract authoring (conversation + staged changesets). */
    readonly assistant: AssistantResource;
    /** `identity.keys`: the tenant's API keys (ADR-0151 D3), the section `identity/keys`. */
    readonly identity: ContractIdentityResource;

    constructor(client: FetchClient) {
        this.spec = new ContractSpec(client);
        this.entities = new ContractEntities(client);
        this.roles = new RolesResource(client);
        this.authorization = new ContractAuthorization(client);
        this.metadata = new MetadataResource(client);
        this.capabilities = new CapabilitiesResource(client);
        this.schemas = new SchemasResource(client);
        this.constraints = new ConstraintsResource(client);
        this.events = new ContractEventsResource(client);
        const roots = new ContractAgentRoots(client);
        this.llm = roots.llm;
        this.treatment = roots.treatment;
        this.channels = roots.channels;
        this.mcpServers = roots.mcpServers;
        this.timezone = roots.timezone;
        this.labels = roots.labels;
        this.locales = roots.locales;
        this.schedules = roots.schedules;
        this.batch = batchOf(client);
        this.drafts = new DraftsResource(client);
        this.publications = new PublicationsResource(client);
        this.actions = new ContractActionsResource(client);
        this.flows = new ContractFlowsResource(client);
        this.assistant = new AssistantResource(client);
        this.identity = new ContractIdentityResource(client);
    }
}
