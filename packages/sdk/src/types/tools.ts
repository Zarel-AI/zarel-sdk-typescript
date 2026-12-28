// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// ── Tools ────────────────────────────────────────────────────────────────
import type { SortSpec } from './records';

export interface UserVisibleAction {
    action: 'create' | 'read' | 'list' | 'update' | 'delete' | 'availability';
    owned_only: boolean;
    /**
     * A write verb (create, update, delete) carrying a named action: the bare record surface
     * refuses its generic write `action_required`, and the verb is performed by dispatching one
     * of `dispatchable_actions` instead. Omitted otherwise.
     */
    requires_named_action?: true;
}

export interface FieldToolDefinition {
    name: string;
    type: string;
    required: boolean;
    label?: string;
    description?: string;
    config?: Record<string, unknown>;
    options?: string[];
    /**
     * Enum value → localized display label, resolved from the field's i18n
     * sidecar at projection time. Present only for enum fields; options with no
     * authored label are omitted, so consumers MUST fall back to the raw
     * `options` code when a key is absent. (Mirror of the contract-side
     * `FieldToolDefinition` — kept in lockstep.)
     */
    values?: Record<string, string>;
    default?: unknown;
    references?: string;
    /**
     * The effective display field of the *referenced* entity for a
     * reference/reference[] field — the field a client labels/searches the target
     * by. Resolved server-side; omitted when unresolvable.
     * (Mirror of the contract-side `FieldToolDefinition` — kept in lockstep.)
     */
    display_field?: string;
    constraints?: Record<string, unknown>;
    compute?: {
        expression?: string;
        strategy?: 'write' | 'read';
        cache?: boolean;
    };
    // Parameter binding — signals the field's value is server-authoritative
    // (`bind`) or rule-constrained (`assert` / `immutable_after_set`).
    binding?:
        | { bind: string }
        | { assert: string }
        | { immutable_after_set: true };
    /**
     * The field is `personal` (ADR-0153): its value is never read by the database, so a list is filtered and
     * sorted by it by the server in memory (Amendment 20): by `eq`, `in`, `is_empty` and `is_not_empty`, and for a
     * text by `contains`, `startsWith` and `endsWith` — any other operator is refused as `sealed_operator_refused`
     * — over at most 10,000 records, past which the list is refused as `search_too_wide`. Omitted when not personal.
     * (Mirror of the contract-side `FieldToolDefinition` — kept in lockstep.)
     */
    personal?: true;
    /**
     * The contract declares the field hidden from the model: the model door refuses a filter or a sort by it.
     * Omitted when the model may see it. (Mirror of the contract-side `FieldToolDefinition` — kept in lockstep.)
     */
    model_hidden?: 'reference' | 'absent';
    /**
     * Why a list can neither be filtered nor sorted by this field — a value computed when a record is
     * read that the database cannot compute for every row — which the server refuses. Omitted when a
     * list may name it. (Mirror of the contract-side `FieldToolDefinition` — kept in lockstep.)
     */
    not_queryable?: string;
    /**
     * The field is governed by a state machine, and `initial` is the state every record is born at
     * (its declared `default`). A create takes no value for it; a later state is reached by a
     * transition. Omitted when the field declares no transition.
     * (Mirror of the contract-side `FieldToolDefinition` — kept in lockstep.)
     */
    governed?: { initial: string };
}

export interface UserVisibleEntityTool {
    entity_name: string;
    entity_label: string;
    description?: string;
    actions: UserVisibleAction[];
    fields: FieldToolDefinition[];
    tool_names: string[];
    /**
     * The order a list of this entity comes back in when the caller names no `sort` — the
     * entity's declared `default_sort`. Omitted when it declares none.
     */
    default_sort?: SortSpec[];
}

/**
 * Per-edge projection of a `StateMachineTransition` exposed to UIs through
 * the catalog. `requires_reason` is omitted when the
 * underlying flag is `false` or absent.
 */
export interface Transition {
    from: string;
    to: string;
    requires_reason?: boolean;
}

/**
 * A transition THIS caller may take, as the server's floor reads the grants that open it. `when_owner`
 * marks a transition the caller takes only on a record it owns. The server still judges every request.
 * (Mirror of the contract-side `ActorTransition` — kept in lockstep.)
 */
export interface ActorTransition {
    from: string;
    to: string;
    requires_reason?: true;
    when_owner?: true;
    /** The named actions this transition may be taken through; absent ⇒ no named action takes it. */
    actions?: readonly string[];
}

/**
 * Per-user projection of a state-machine `(entity, field)` transition tool
 * pair. Carries the rendering inputs needed by the UI surfaces
 * (`<FieldTransitions>`, `<ApprovalRequestQueue>`).
 */
export interface UserVisibleTransitionTool {
    entity_name: string;
    field_name: string;
    request_tool_name: string;
    list_pending_tool_name: string;
    target_states: readonly string[];
    transitions: readonly Transition[];
    /** The transitions of `transitions` this caller may take, in the same order. */
    actor_transitions: readonly ActorTransition[];
    /** The transitions this caller may not take but may ask for: they wait for an approver (`POST /runtime/approval-requests`). Disjoint from `actor_transitions`. */
    actor_requests: readonly ActorTransition[];
    field_label?: string;
    field_description?: string;
    inspect: boolean;
}

/**
 * Per-user projection of a YAML-declared `action` the user is
 * authorized to dispatch. Carries the rendering inputs needed by the UI
 * surfaces (`<EntityActions>`, `<EntityRecordActions>`).
 *
 * ONE ENTRY IN EITHER `actions[]` OR `dispatchable_actions[]` — the element type is shared and
 * the RULE is not: `actions[]` is exposed AND granted, `dispatchable_actions[]` is granted.
 */
export interface UserVisibleActionTool {
    /** Action name from YAML — unique within the tenant. */
    name: string;
    /** Underlying entity the action operates on. */
    entity: string;
    /** CRUD verb the action invokes server-side. */
    verb: 'create' | 'read' | 'update' | 'delete' | 'list';
    /** Human-readable description (from YAML `action.description`). */
    description?: string;
    /** Dispatcher-recognised intent string — `action.<name>` or `external.<ns>.<tool>`. */
    intent_type: string;
    /** Whether the action is native (declared in tenant YAML) or external. */
    provenance: 'native' | 'external';
    /**
     * The fields the action declares it writes: its whole input, which its form takes, narrowed by
     * the caller's grant. Empty for a `read`, `list` or `delete` action. A dispatch stating another
     * field is refused `action_required`.
     */
    writes: string[];
}

/**
 * Per-tenant role declaration. Always projected for every caller — read-only
 * metadata used by UIs to render role pickers and label other catalog
 * references. Editing is gated separately by the `roles` contract-section
 * policy (surfaced to UIs via {@link UserToolCatalog.admin_sections}).
 */
export interface UserVisibleRole {
    name: string;
    label?: string;
    description?: string;
}

/**
 * Per-tenant flow declaration projected for users with `inspect` policy on the
 * flow (open by default). Only carries what a navigation list needs — the
 * full editable shape is fetched from the contract API.
 */
export interface UserVisibleFlow {
    name: string;
    description?: string;
}

/**
 * Mirror of `@zarel-ai/contract-model`'s `CONTRACT_SECTION_NAMES`. The closed set
 * of contract sections; `UserToolCatalog.admin_sections` is a subset (the
 * sections the user can `update`). The SDK has no dependencies and does not
 * import the contract package, so this is a hand-maintained mirror: keep it
 * equal to the contract package's list.
 */
export const CONTRACT_SECTION_NAMES = [
    'metadata', 'entities', 'roles', 'actions', 'schemas',
    'capabilities', 'flows', 'constraints', 'events', 'schedules',
    'llm', 'embeddings', 'payments', 'treatment',
    'channels', 'channels/keys',
    'mcp_servers', 'quotas', 'timezone', 'identity', 'identity/keys', 'labels',
    'authorization',
] as const;

export type ContractSectionName = typeof CONTRACT_SECTION_NAMES[number];

export interface UserToolCatalog {
    tenant_name: string;
    user_name: string;
    user_roles: string[];
    entities: UserVisibleEntityTool[];
    /** Trio-coupled state-machine projection. */
    transitions?: UserVisibleTransitionTool[];
    /**
     * THE TOOL SURFACE — every EXPOSED action, exactly the actions offered as MCP tools.
     */
    actions?: UserVisibleActionTool[];
    /**
     * EVERY GRANTED action, exposure irrelevant — what may be DISPATCHED by name through
     * `POST /runtime/actions/:name`.
     *
     * A UI offering action buttons reads THIS one, not `actions`. An unexposed action has no MCP
     * tool and is still dispatchable, and the bare `/runtime/records` surface answers
     * `action_required` for a verb that carries a named action — so a button missing here leaves
     * the verb with no path at all.
     */
    dispatchable_actions?: UserVisibleActionTool[];
    /** Declared roles in the tenant contract (read-only metadata). */
    roles: UserVisibleRole[];
    /** Flows the user can `inspect` (open by default). */
    flows: UserVisibleFlow[];
    /**
     * Contract sections the user can `update`. A UI can derive which admin
     * **mutation** pages to offer (roles, flows, authorization,
     * state machines, settings) and the admin-tier pages (imports, API keys)
     * from this.
     */
    admin_sections: ContractSectionName[];
}

export interface ToolCatalogResponse {
    success: true;
    catalog: UserToolCatalog;
}

export interface McpToolDefinition {
    name: string;
    title?: string;
    description?: string;
    inputSchema?: Record<string, unknown>;
}

export interface McpToolsResponse {
    tools: McpToolDefinition[];
}

export interface ToolCallRequest {
    tool: string;
    parameters: Record<string, unknown>;
}

/**
 * What `tools.call` answers. A tool that writes (`assign_role`, `set_role_expiry`, `revoke_role`, `recompute_entity`) answers what its
 * own operation does; every other tool answers the tool result: `content`, and `isError` when the tool refused.
 */
export type ToolCallResponse = Record<string, unknown>;
