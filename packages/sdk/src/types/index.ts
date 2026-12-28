// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
export type {
    AssistantConversationTurn,
    AssistantSessionSummary,
    AssistantTurnAccepted,
    ConversationRequest,
    ConversationResponse,
    ConversationTurn,
    InteractionContext,
    ConversationDebugInfo,
    ConversationTurnReplay,
    ConversationTurnAccepted,
    ConversationPendingApproval,
    ConversationPendingConfirmation,
    ConversationConnectionRequired,
    ConfirmationDecisionRequest,
} from './conversation';
export { isTurnAccepted } from './conversation';

export type {
    ActionDispatchOptions,
    ActionDispatchParams,
    ActionDispatchSuccessResponse,
} from './actions';

export type {
    ConfirmationGuard,
    ConfirmationChallenge,
    ConfirmationRetryOptions,
} from './confirmation';

export type {
    ToolCatalogResponse,
    McpToolsResponse,
    ToolCallRequest,
    ToolCallResponse,
    UserToolCatalog,
    UserVisibleEntityTool,
    UserVisibleAction,
    UserVisibleTransitionTool,
    Transition,
    ActorTransition,
    UserVisibleActionTool,
    FieldToolDefinition,
    McpToolDefinition,
} from './tools';

export type {
    WorkflowReplayRequest,
    WorkflowReplayResponse,
    WorkflowReplayResult,
    WorkflowReplayEmptyResult,
    WorkflowReplayEventResult,
    WorkflowStateMachineConfig,
    WorkflowTransitionConfig,
} from './workflows';

export type {
    StateMachineInstance,
    StateMachineInstanceListResponse,
    StateMachineInstanceResponse,
    StateMachineEventListParams,
    StateMachineEvent,
    StateMachineEventListResponse,
    StateMachineEventResponse,
} from './state-machine';

export type {
    ApprovalRequestStatus,
    ApprovalRequestListParams,
    ApprovalRequestItem,
    ApprovalRequestListResponse,
    ApprovalRequestResponse,
    ApprovalRequestCreateBody,
    ApprovalRequestPatchBody,
    ApprovalRequestResolveInput,
    ApprovalRequestPatchResponse,
} from './approval-requests';

export type {
    PublicationStatus,
    SectionApprovalMode,
    Publication,
    PublicationProposed,
    PublicationListParams,
    PublicationApproveRequest,
    PublicationApproveResult,
    PublicationActivateResult,
    AwaitedRecords,
    PublicationRejectRequest,
    PublicationDecisionRequest,
} from './publications';

export type {
    FlowInstance,
    FlowInstanceListResponse,
    FlowInstanceResponse,
    FlowEvent,
    FlowEventKind,
    FlowEventListResponse,
    FlowEventResponse,
    FlowCallback,
    FlowCallbackStatus,
    FlowCallbackListResponse,
    FlowCallbackResolution,
    FlowCallbackResolveResponse,
    FlowCallbackResponse,
    SettledFlowCallback,
} from './flows';

export type {
    RecordData,
    RefLabel,
    RecordListParams,
    RecordListResponse,
    AvailabilityParams,
    AvailabilityResponse,
    AvailabilitySlot,
    RecordResponse,
    RecordRewriteOptions,
    VersionedRecord,
} from './records';

// The contract-plane flow types, and `ContractDeletedAck` — the shape EVERY contract DELETE
// answers, on every family. Exported here as well as from the package root, so a consumer that
// imports from `@zarel-ai/sdk/types` can name them instead of retyping them.
export type {
    ContractFlow,
    ContractFlowInput,
    ContractFlowStep,
    ContractFlowStepInline,
    ContractFlowOnCompletion,
    ContractFlowOnCompletionInline,
    ContractDeletedAck,
} from './flows-contract';

// The treatment family. Same reason as the block above.
export type {
    ContractTreatment,
    ContractTreatmentWrite,
    ContractTreatmentRails,
    ContractProfile,
    ContractProfileWrite,
    ContractProfileCreate,
    ContractTenantMetadata,
    ContractTenantMetadataWrite,
    ContractTenantMetadataPatch,
} from './treatment-contract';

// The four flat collections. Same reason again.
export type {
    CapabilityRecord,
    CapabilityCreate,
    CapabilityWrite,
    SchemaRecord,
    SchemaCreate,
    SchemaWrite,
    ConstraintRecord,
    ConstraintCreate,
    ConstraintWrite,
} from './collections-contract';

// `mcp-servers`, its nested `allowed-tools` and `events/rules`. Same reason again.
export type {
    McpRetryPolicy,
    McpServerRecord,
    McpServerCreate,
    McpServerWrite,
    McpAllowedToolRecord,
    McpAllowedToolCreate,
    McpAllowedToolWrite,
    WebhookEventEffect,
    FlowEventEffect,
    EventRuleEffect,
    EventRuleRecord,
    RecordCreatedRule,
    RecordUpdatedRule,
    RecordDeletedRule,
    StateTransitionedRule,
    SystemEventRule,
    EventRuleWrite,
    EventRulePatch,
} from './mcp-and-events-contract';

export type {
    ContractEntity,
    ContractEntityField,
    ContractEntityFieldList,
    ContractEntityFieldRecord,
    ContractEntityFieldRef,
    ContractEntityList,
    ContractEntityRecord,
    ContractEntitySummary,
    ContractFieldTransition,
    EntityInput,
    EntityReplaceInput,
    EntityWriteInput,
    FieldDefinitionInput,
    FieldReplaceInput,
    FieldWriteInput,
    ToolExecutionResult,
} from './entities';

export type {
    RoleAssignRequest,
    EventDelivery,
    EventDeliveryListResponse,
    EventSubscriptionInput,
    EventSubscriptionPatch,
    ErrorBody,
} from './platform';

export type {
    HealthResponse,
} from './system';

export type {
    ImportExecutionMode,
    BulkImportItem,
    BulkImportRequest,
    BulkImportItemResult,
    SnapshotImportFile,
    SnapshotImportRequest,
} from './imports';

export type {
    Trace,
    TraceEvent,
    TraceEventError,
    TraceOutcome,
    TraceStage,
    TraceSummary,
    TraceUserRef,
    TraceListParams,
    TraceListResponse,
} from './traces';

export type {
    SpecReplaces,
    SpecReplaceableRoot,
    SpecFiles,
    SpecPublishRequest,
    SpecSemanticsPublishRequest,
    SpecPublishResponse,
    SpecPublishProposedResponse,
    SpecPublishReplay,
    SpecPublishProposedReplay,
    StrippedGrant,
    SpecDiffRequest,
    SpecApplyRequest,
    SpecApplyResponse,
    SpecApplyUnchangedResponse,
    SpecApplyProposedResponse,
    SpecApplyReplay,
    SpecApplyProposedReplay,
    SpecSnapshotV1Response,
    SpecDryRunStatus,
    SpecDryRunSubmitRequest,
    SpecDryRunSubmitResponse,
    SpecDryRunReport,
    SpecDryRunJob,
} from './contracts';

export type {
    ConversationSessionStatus,
    ConversationSessionSummary,
    ConversationTurnRecord,
    ConversationTurnAnswer,
    ConversationActionRecord,
    ConversationSessionDetail,
    ConversationSessionListParams,
    ConversationSessionListResponse,
    ConversationSessionDetailResponse,
    ConversationSessionActionsResponse,
} from './conversation-sessions';

export type {
    McpJsonRpcRequest,
    McpJsonRpcResponse,
    McpJsonRpcSuccess,
    McpJsonRpcError,
} from './mcp';
