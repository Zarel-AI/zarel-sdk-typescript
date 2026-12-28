// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// Runtime plane namespace.
//
// Resources here target `{tenant}.zarel.ai/v1` with `runtimeToken`
// (JWT class 'runtime'). Composed from the Resource classes under
// ../resources/*; the namespaces here only shape how a caller reaches
// them, not what goes on the wire.
//
// Plane token guard: the FetchClient bound to this namespace has
// `requireTokenCode: 'runtime_token_missing'`, so every call throws
// ZarelAuthError before network I/O when runtimeToken is absent.

import type { FetchClient } from '../_internal/fetch-client';
import { ConversationResource } from '../resources/conversation';
import { ConversationSessionsResource } from '../resources/conversation-sessions';
import { ChannelsResource } from '../resources/channels';
import { ChannelCredentialsResource } from '../resources/channel-credentials';
import { RuntimePayments } from '../resources/payments';
import { ToolsResource } from '../resources/tools';
import { RecordsResource } from '../resources/records';
import { StateMachineResource } from '../resources/state-machine';
import { ApprovalRequestsResource } from '../resources/approval-requests';
import { SchedulesResource } from '../resources/schedules';
import { ApprovalNoticesResource } from '../resources/approval-notices';
import { ConfirmationsResource } from '../resources/confirmations';
import { RoleAssignmentsResource } from '../resources/role-assignments';
import { SubjectsResource } from '../resources/subjects';
import { UsersResource } from '../resources/users';
import { RuntimeEntitiesResource } from '../resources/runtime-entities';
import { WriteJobsResource } from '../resources/write-jobs';
import { EventsResource } from '../resources/events';
import { ImportsResource } from '../resources/imports';
import { FlowsResource } from '../resources/flows';
import { LlmServicesResource } from '../resources/llm-services';
import { LlmCredentialsResource } from '../resources/llm-credentials';
import { CredentialsResource } from '../resources/credentials';
import { EmbeddingCredentialsResource } from '../resources/embedding-credentials';
import { McpCredentialsResource } from '../resources/mcp-credentials';
import { McpConnectionsResource } from '../resources/mcp-connections';
import { ChannelLinksResource } from '../resources/channel-links';
import { IdentityUpstreamCredentialsResource } from '../resources/identity-upstream-credentials';
import { ActionsResource } from '../resources/actions';
import { TracesResource } from '../resources/traces';
import { AuditResource } from '../resources/audit';
import { SessionResource } from '../resources/session';
import { RegistrationResource } from '../resources/registration';
import { ReceiptsResource } from '../resources/receipts';
import { RefusalsResource } from '../resources/refusals';
import { SystemResource } from '../resources/system';
import { AuthorizationsResource } from '../resources/authorizations';
import { McpResource } from '../resources/mcp';

// ── Composite sub-namespaces (idiomatic taxonomy) ──────────────────────

class RuntimeConversationSessions {
    readonly actions: { list: ConversationResource['actions'] };
    constructor(private readonly _conversation: ConversationResource, private readonly _sessions: ConversationSessionsResource) {
        this.actions = {
            list: _conversation.actions.bind(_conversation),
        };
    }
    list = (...args: Parameters<ConversationResource['sessions']>): ReturnType<ConversationResource['sessions']> =>
        this._conversation.sessions(...args);
    get = (sessionKey: string, opts?: Parameters<ConversationResource['session']>[1]): ReturnType<ConversationResource['session']> => this._conversation.session(sessionKey, opts);
    /** One stored turn of the session. */
    turn = (...args: Parameters<ConversationResource['turn']>): ReturnType<ConversationResource['turn']> => this._conversation.turn(...args);
    create = (input: Parameters<ConversationSessionsResource['create']>[0]): ReturnType<ConversationSessionsResource['create']> => this._sessions.create(input);
    delete = (sessionKey: string): Promise<void> => this._conversation.deleteSession(sessionKey);
}

class RuntimeConversation {
    readonly sessions: RuntimeConversationSessions;
    private readonly _conversation: ConversationResource;
    constructor(client: FetchClient) {
        this._conversation = new ConversationResource(client);
        this.send = this._conversation.send.bind(this._conversation);
        this.ask = this._conversation.ask.bind(this._conversation);
        const sessions = new ConversationSessionsResource(client);
        this.sessions = new RuntimeConversationSessions(this._conversation, sessions);
    }
    /** Bound whole, because `Parameters<>` of an overloaded method reads only its last overload. */
    readonly send: ConversationResource['send'];
    /** Send a message and answer once its turn has settled. Bound whole, like `send`. */
    readonly ask: ConversationResource['ask'];
    /** Decide on the confirmation a turn left pending (`pending_confirmation.id`). */
    confirm = (...args: Parameters<ConversationResource['confirm']>): ReturnType<ConversationResource['confirm']> =>
        this._conversation.confirm(...args);
    /** Wait for a turn answered `202` to settle, and answer its stored answer. */
    settled = (...args: Parameters<ConversationResource['settled']>): ReturnType<ConversationResource['settled']> =>
        this._conversation.settled(...args);
}

class RuntimeFlows {
    readonly instances: {
        list: FlowsResource['listInstances'];
        get: FlowsResource['getInstance'];
    };
    // The appended lifecycle log (`/runtime/flows/events`) — where per-step
    // history lives. Mirrors the shape of `stateMachine.events`.
    readonly events: {
        list: FlowsResource['listEvents'];
        get: FlowsResource['getEvent'];
    };
    // `list` / `get` return the callbacks a caller needs in order to KNOW which
    // callback to `resolve`.
    readonly callbacks: {
        list: FlowsResource['listCallbacks'];
        get: FlowsResource['getCallback'];
        resolve: FlowsResource['resolveCallback'];
    };
    constructor(client: FetchClient) {
        const f = new FlowsResource(client);
        this.instances = {
            list: f.listInstances.bind(f),
            get: f.getInstance.bind(f),
        };
        this.events = {
            list: f.listEvents.bind(f),
            get: f.getEvent.bind(f),
        };
        this.callbacks = {
            list: f.listCallbacks.bind(f),
            get: f.getCallback.bind(f),
            resolve: f.resolveCallback.bind(f),
        };
    }
}

class RuntimeStateMachine {
    readonly instances: {
        list: StateMachineResource['listInstances'];
        get: StateMachineResource['getInstance'];
    };
    readonly events: {
        list: StateMachineResource['listEvents'];
        get: StateMachineResource['getEvent'];
    };
    readonly replay: StateMachineResource['replay'];
    constructor(client: FetchClient) {
        const sm = new StateMachineResource(client);
        this.instances = {
            list: sm.listInstances.bind(sm),
            get: sm.getInstance.bind(sm),
        };
        this.events = {
            list: sm.listEvents.bind(sm),
            get: sm.getEvent.bind(sm),
        };
        this.replay = sm.replay.bind(sm);
    }
}

class RuntimeApprovalRequests {
    readonly list: ApprovalRequestsResource['listApprovalRequests'];
    readonly listPending: ApprovalRequestsResource['listPendingApprovalRequests'];
    readonly countPending: ApprovalRequestsResource['countPendingApprovalRequests'];
    readonly get: ApprovalRequestsResource['getApprovalRequest'];
    readonly create: ApprovalRequestsResource['createApprovalRequest'];
    readonly resolve: ApprovalRequestsResource['resolveApprovalRequest'];
    constructor(client: FetchClient) {
        const requests = new ApprovalRequestsResource(client);
        this.list = requests.listApprovalRequests.bind(requests);
        this.listPending = requests.listPendingApprovalRequests.bind(requests);
        this.countPending = requests.countPendingApprovalRequests.bind(requests);
        this.get = requests.getApprovalRequest.bind(requests);
        this.create = requests.createApprovalRequest.bind(requests);
        this.resolve = requests.resolveApprovalRequest.bind(requests);
    }
}

class RuntimeSchedules {
    readonly list: SchedulesResource['listScheduleActivity'];
    constructor(client: FetchClient) {
        const schedules = new SchedulesResource(client);
        this.list = schedules.listScheduleActivity.bind(schedules);
    }
}

class RuntimeApprovalNotices {
    readonly list: ApprovalNoticesResource['listApprovalNotices'];
    readonly markSeen: ApprovalNoticesResource['markApprovalNoticeSeen'];
    constructor(client: FetchClient) {
        const notices = new ApprovalNoticesResource(client);
        this.list = notices.listApprovalNotices.bind(notices);
        this.markSeen = notices.markApprovalNoticeSeen.bind(notices);
    }
}

class RuntimeConfirmations {
    readonly list: ConfirmationsResource['listConfirmations'];
    readonly decide: ConfirmationsResource['decideConfirmation'];
    constructor(client: FetchClient) {
        const confirmations = new ConfirmationsResource(client);
        this.list = confirmations.listConfirmations.bind(confirmations);
        this.decide = confirmations.decideConfirmation.bind(confirmations);
    }
}

class RuntimeEvents {
    readonly subscriptions: {
        list: EventsResource['listSubscriptions'];
        create: EventsResource['subscribe'];
        update: EventsResource['updateSubscription'];
        delete: EventsResource['deleteSubscription'];
    };
    readonly deliveries: {
        list: EventsResource['listDeliveries'];
    };
    // Typed SSE stream over GET /runtime/events/stream.
    readonly stream: EventsResource['stream'];
    // Async-iterable (pull) view over the same stream.
    readonly iterate: EventsResource['iterate'];
    constructor(client: FetchClient) {
        const e = new EventsResource(client);
        this.subscriptions = {
            list: e.listSubscriptions.bind(e),
            create: e.subscribe.bind(e),
            update: e.updateSubscription.bind(e),
            delete: e.deleteSubscription.bind(e),
        };
        this.deliveries = {
            list: e.listDeliveries.bind(e),
        };
        this.stream = e.stream.bind(e);
        this.iterate = e.iterate.bind(e);
    }
}

class RuntimeRoles {
    readonly assignments: RoleAssignmentsResource;
    constructor(client: FetchClient) {
        this.assignments = new RoleAssignmentsResource(client);
    }
}

class RuntimeLlm {
    readonly services: LlmServicesResource;
    readonly credentials: LlmCredentialsResource;
    constructor(client: FetchClient) {
        this.services = new LlmServicesResource(client);
        this.credentials = new LlmCredentialsResource(client);
    }
}

class RuntimeEmbeddings {
    readonly credentials: EmbeddingCredentialsResource;
    constructor(client: FetchClient) {
        this.credentials = new EmbeddingCredentialsResource(client);
    }
}

/** The tenant's external MCP servers: their credentials, and the caller's own connections (ADR-0152 D2). */
class RuntimeMcpServers {
    readonly credentials: McpCredentialsResource;
    readonly connections: McpConnectionsResource;
    constructor(client: FetchClient) {
        this.credentials = new McpCredentialsResource(client);
        this.connections = new McpConnectionsResource(client);
    }
}

/** How the tenant's people sign in: the client secrets of the identity upstreams its contract declares. */
class RuntimeIdentity {
    readonly upstreamCredentials: IdentityUpstreamCredentialsResource;
    constructor(client: FetchClient) {
        this.upstreamCredentials = new IdentityUpstreamCredentialsResource(client);
    }
}

class RuntimeImports {
    private readonly _imp: ImportsResource;
    constructor(client: FetchClient) {
        this._imp = new ImportsResource(client);
    }
    snapshot = (...args: Parameters<ImportsResource['snapshot']>): ReturnType<ImportsResource['snapshot']> =>
        this._imp.snapshot(...args);
    exportSnapshot = (): ReturnType<ImportsResource['exportSnapshot']> => this._imp.exportSnapshot();
}

// ── Top-level RuntimeNamespace ─────────────────────────────────────────

export class RuntimeNamespace {
    readonly records: RecordsResource;
    readonly conversation: RuntimeConversation;
    readonly tools: ToolsResource;
    readonly flows: RuntimeFlows;
    readonly stateMachine: RuntimeStateMachine;
    readonly approvalRequests: RuntimeApprovalRequests;
    /** The word owed to the person who raised a request once it ended. */
    readonly approvalNotices: RuntimeApprovalNotices;
    /** What the clock has fired for each schedule and fires next. */
    readonly schedules: RuntimeSchedules;
    /** The confirmations of the writes an MCP client is waiting on the person it acts for: theirs alone to list and decide. */
    readonly confirmations: RuntimeConfirmations;
    readonly events: RuntimeEvents;
    readonly roles: RuntimeRoles;
    // The people the tenant knows, as identities: issuing the credential codes that set their password.
    readonly users: UsersResource;
    /** The data subjects the contract declares: erasing one, which destroys their key. */
    readonly subjects: SubjectsResource;
    // Recompute rewrites records, so its verb is here; entity
    // AUTHORING stays on `contract.entities`.
    readonly entities: RuntimeEntitiesResource;
    /** The jobs a write with no known bound is carried out as (a recompute, a bulk import): read one as it stands. */
    readonly jobs: WriteJobsResource;
    readonly llm: RuntimeLlm;
    readonly embeddings: RuntimeEmbeddings;
    /** The credential catalogue: every credential the contract needs, and what a write of each takes. */
    readonly credentials: CredentialsResource;
    readonly mcpServers: RuntimeMcpServers;
    readonly identity: RuntimeIdentity;
    readonly traces: TracesResource;
    // Audit tamper-evidence bundle download (binary .tar.gz).
    readonly audit: AuditResource;
    readonly session: SessionResource;
    // Whether the tenant lets people register themselves (any principal, anonymous included).
    readonly registration: RegistrationResource;
    // The caller's own governance receipts (self-scoped, no `read` on `audit/traces`).
    readonly receipts: ReceiptsResource;
    // What was refused across the tenant, and the refused writes marked as cases of a contract change.
    readonly refusals: RefusalsResource;
    readonly actions: ActionsResource;
    readonly imports: RuntimeImports;
    readonly system: SystemResource;
    // Effective-authorizations introspection.
    readonly authorizations: AuthorizationsResource;
    // Typed path for the raw MCP stream POST, carrying `mcpToken`.
    readonly mcp: McpResource;
    // The channel ops (channel-class credential only, but for the operator's `listDirectives`). The closed SDK duplex
    // surface a channel gateway uses.
    readonly channels: ChannelsResource;
    /** A person's links of their channel accounts to themselves (channels §7). */
    readonly channelLinks: ChannelLinksResource;
    /** The bot token of the tenant's own bot, per declared channel (write-only; masked on read). */
    readonly channelCredentials: ChannelCredentialsResource;
    // The payments edge's directive steps (payments-class credential only, each for its own service).
    readonly payments: RuntimePayments;

    /**
     * `client` is the runtime plane, with the runtime token; `mcpClient` is the MCP server on the same
     * host, with its own token — a resource of its own, whose audience no other route accepts.
     */
    constructor(client: FetchClient, mcpClient: FetchClient) {
        this.records = new RecordsResource(client);
        this.conversation = new RuntimeConversation(client);
        this.tools = new ToolsResource(client);
        this.flows = new RuntimeFlows(client);
        this.stateMachine = new RuntimeStateMachine(client);
        this.approvalRequests = new RuntimeApprovalRequests(client);
        this.approvalNotices = new RuntimeApprovalNotices(client);
        this.schedules = new RuntimeSchedules(client);
        this.confirmations = new RuntimeConfirmations(client);
        this.events = new RuntimeEvents(client);
        this.roles = new RuntimeRoles(client);
        this.subjects = new SubjectsResource(client);
        this.users = new UsersResource(client);
        this.entities = new RuntimeEntitiesResource(client);
        this.jobs = new WriteJobsResource(client);
        this.llm = new RuntimeLlm(client);
        this.embeddings = new RuntimeEmbeddings(client);
        this.credentials = new CredentialsResource(client);
        this.mcpServers = new RuntimeMcpServers(client);
        this.identity = new RuntimeIdentity(client);
        this.traces = new TracesResource(client);
        this.audit = new AuditResource(client);
        this.session = new SessionResource(client);
        this.registration = new RegistrationResource(client);
        this.receipts = new ReceiptsResource(client);
        this.refusals = new RefusalsResource(client);
        this.actions = new ActionsResource(client);
        this.imports = new RuntimeImports(client);
        this.system = new SystemResource(client);
        this.authorizations = new AuthorizationsResource(client);
        this.mcp = new McpResource(mcpClient);
        this.channels = new ChannelsResource(client);
        this.channelLinks = new ChannelLinksResource(client);
        this.channelCredentials = new ChannelCredentialsResource(client);
        this.payments = new RuntimePayments(client);
    }
}
