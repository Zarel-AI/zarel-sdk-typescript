// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// ── Main client ─────────────────────────────────────────────────────────
export { Zarel, runtimeBaseUrlOf } from './client';
// A tenant's name is the first label of its hosts: the one derivation, shared with the services.
export { TENANT_NAME_FORM, tenantNameOrNull, adminHostOf, identityHostOf, runtimeHostOf, tenantHostBesidePlatform } from './tenant-host';
// Where a tenant's planes are, from an installation's base domain: free of the environment (a client states the installation).
export {
    getBaseDomain, getApiPathPrefix, buildSubdomainOrigin, buildTenantSubdomainOrigin, buildRuntimeApiBaseUrl,
    buildTenantAdminOrigin, buildContractApiBaseUrl, buildTenantIdentityOrigin, buildSubdomainOriginPattern,
} from './tenant-address';
export type { TenantAddressing } from './tenant-address';
export type { ZarelOptions } from './client';

// ── Plane namespaces (for advanced consumer typing) ─────────────────────
export { RuntimeNamespace } from './runtime';
export { ContractNamespace } from './contract';
export { ContractAgentRoots } from './contract/roots';
export { PlatformNamespace, type PlatformApi } from './platform';
export * from './platform/types';
export { SPEC_REPLACEABLE_ROOTS } from './types/contracts';

// ── The tenant's identity provider: the OpenID Connect client every browser, CLI and script uses ──
export * from './identity';

// ── Errors ──────────────────────────────────────────────────────────────
export { ZarelError, ZarelAPIError, ZarelAuthError, ZarelTimeoutError, thrownTextOf } from './errors';
export type { ZarelAuthErrorCode } from './errors';

// ── Environments: waiting for an accepted environment to be usable ──
export { waitUntilActive, ZarelEnvironmentFailedError } from './environments/wait-until-active';
export type { EnvironmentState, EnvironmentStatus, WaitUntilActiveOptions } from './environments/wait-until-active';

// ── Locale ──────────────────────────────────────────────────────────────
export type { LocaleOptions, SdkLocale } from './types/locale';

// ── Types ───────────────────────────────────────────────────────────────
export type {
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
} from './types/conversation';
export { isTurnAccepted, isTurnReplay } from './types/conversation';
export type { ConversationAsked, ConversationSettled, ConversationSettledAnswer, SettleOptions } from './resources/conversation';
// Channel-ops DTOs + resource.
export { ChannelsResource, type ChannelPartyAction, type ChannelPartyActionResult, type ChannelPartyActionResultOf } from './resources/channels';
export { RefusalsResource, type RefusalList, type RefusalGroup, type RefusalListParams, type RefusedWriteCase, type RefusedWriteExpectation } from './resources/refusals';
export { ChannelLinksResource, type ChannelLink, type ChannelLinks, type ChannelLinkCode } from './resources/channel-links';
export {
    CredentialsResource,
    type CredentialSlot,
    type CredentialBodyField,
    type CredentialKind,
    type CredentialWriteShapes,
    type CredentialBodyOf,
    type CredentialOf,
} from './resources/credentials';
export {
    PaymentCredentialsResource,
    PaymentDirectivesResource,
    PaymentEventsResource,
    RuntimePayments,
    type NormalizedPaymentEvent,
    type PaymentCredentialMetadata,
    type PaymentEventAdmission,
    type PaymentClaimableDirective,
    type PaymentDirectiveClaim,
    type PaymentDirectiveHeld,
    type PaymentDirectiveProviderStatus,
    type PaymentDirectiveReport,
    type PaymentDirectiveStatus,
    type PaymentDirectiveStep,
    type PaymentDirectiveStreamEvent,
    type PaymentServiceOfCredential,
} from './resources/payments';
export type { RoleAssignmentPending } from './resources/role-assignments';
export type { ChannelClaimableDirective, ChannelDirectiveRecord, ChannelDirectiveStatus } from './resources/channels';
export type {
    MintPartyTokenRequest,
    PartyToken,
    ChannelDirectiveContent,
    ChannelDirectiveCorrelation,
    ChannelDirectiveApprovalAction,
    ChannelSendResult,
    ChannelProviderStatus,
    ChannelDirectiveStreamEvent,
    ChannelDirectiveTemplate,
    ChannelTemplateApproval,
    ChannelTemplateLocaleSource,
    ChannelTemplateLocaleState,
    ChannelTemplateState,
} from './types/channels';

export type {
    ActionDispatchOptions,
    ActionDispatchParams,
    ActionDispatchSuccessResponse,
} from './types/actions';

// The confirmation round-trip (`ZarelAPIError.confirmation`).
export type {
    ConfirmationGuard,
    ConfirmationChallenge,
    ConfirmationRetryOptions,
    PendingPersonDecision,
} from './types/confirmation';

// The rule that refused a write (`ZarelAPIError.violation`).
export type { RuleRefusal } from './types/rule-refusal';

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
    UserVisibleRole,
    UserVisibleFlow,
    ContractSectionName,
    FieldToolDefinition,
    McpToolDefinition,
} from './types/tools';

export { CONTRACT_SECTION_NAMES } from './types/tools';

export type {
    WorkflowReplayRequest,
    WorkflowReplayResponse,
    WorkflowReplayResult,
    WorkflowReplayEmptyResult,
    WorkflowReplayEventResult,
    WorkflowStateMachineConfig,
    WorkflowTransitionConfig,
} from './types/workflows';

export type {
    StateMachineInstance,
    StateMachineInstanceListResponse,
    StateMachineInstanceResponse,
    StateMachineEventListParams,
    StateMachineEvent,
    StateMachineEventListResponse,
    StateMachineEventResponse,
} from './types/state-machine';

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
} from './types/approval-requests';
export type { ApprovalNotice, ApprovalNoticeList, ApprovalNoticeSeen } from './types/approval-notices';
export type { ClientConfirmation, ClientConfirmationDecision, ClientConfirmationDecisionRequest, ClientConfirmationList } from './types/confirmations';

export type {
    PublicationStatus,
    SectionApprovalMode,
    Publication,
    PublicationProposed,
    PublicationDiff,
    PublicationPreview,
    PublicationPlan,
    PublicationCaseResult,
    PublicationCaseRun,
    PublicationChange,
    PublicationListParams,
    PublicationApproveRequest,
    PublicationApproveResult,
    PublicationActivateResult,
    AwaitedRecords,
    PublicationRejectRequest,
    PublicationDecisionRequest,
} from './types/publications';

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
} from './types/flows';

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
    FilterOp,
    FilterExpr,
    FilterValue,
    SortDir,
    SortSpec,
} from './types/records';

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
} from './types/entities';

// The published field-type vocabulary, exported so a consumer can name a field type without
// restating the union.
export type { ContractFieldTypeName } from './generated';

// A tenant's API keys as `client.contract.identity.keys` answers them (ADR-0151 D3).
export type { ApiKeyPayload, ApiKeyCreatePayload, CreatedApiKeyPayload } from './generated';

export type {
    ContractFlow,
    ContractFlowInput,
    ContractFlowStep,
    ContractFlowStepInline,
    ContractFlowStepCreate,
    ContractFlowStepWrite,
    ContractFlowOnCompletion,
    ContractFlowOnCompletionInline,
    ContractFlowOnCompletionCreate,
    ContractFlowOnCompletionWrite,
    ContractDeletedAck,
} from './types/flows-contract';

export type { AuthorizationGrant, AuthorizationGrantCreate, AuthorizationQualifiers, AuthorizationStatement, GrantEdit, RemovedGrantActions, RoleAuthorization, AuthorizationOfRoles } from './resources/authorization';
export { GRANT_EDIT_ATTEMPTS, grantQualifiers } from './resources/authorization';
export type { OwnerCeilingEnvelope, EnvelopeGrant, EnvelopeGrantKind } from './resources/authorization-ceiling';
export type { RoleRecord, RoleCreateInput, RoleUpdatePatch } from './resources/roles';

// ── Typed SSE event stream (client.runtime.events.stream) ───────────────────
export type {
    RuntimeStreamEvent,
    ConversationTurnCreatedEvent,
    ConversationTurnCreatedData,
    ConversationTurnCreatedPayload,
    GenericStreamEvent,
    EventStreamHandle,
    EventStreamHandlers,
    EventStreamOptions,
    EventIterateOptions,
} from './types/events-stream';
export { isConversationTurnCreatedEvent } from './types/events-stream';

// ── MCP JSON-RPC transport (client.runtime.mcp.call) ────────────────────────
export type {
    McpJsonRpcRequest,
    McpJsonRpcResponse,
    McpJsonRpcSuccess,
    McpJsonRpcError,
} from './types/mcp';

export type {
    RoleAssignRequest,
    EventDelivery,
    EventDeliveryListResponse,
    EventSubscriptionInput,
    EventSubscriptionPatch,
    EventSubscription,
    EventSubscriptionResponse,
    EventSubscriptionListResponse,
    EventSubscriptionDeactivateResponse,
    ErrorBody,
} from './types/platform';

export type {
    HealthResponse,
} from './types/system';

export type {
    ImportExecutionMode,
    BulkImportItem,
    BulkImportRequest,
    BulkImportItemResult,
    SnapshotImportFile,
    SnapshotImportRequest,
} from './types/imports';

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
} from './types/conversation-sessions';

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
} from './types/traces';

export type {
    AuditRowLogName,
    BindingViolationAuditRow,
    TopicRefusalAuditRow,
    AuditListParamsBase,
    BindingViolationAuditListParams,
    TopicRefusalAuditListParams,
    AuditListResponse,
} from './types/audit';

// The evidence half of `audit`. `AuditRowLogName` above names the
// privacy-preserving ROW-TABLES; these name the event HASH-CHAINS. The two share
// a URL prefix and nothing else. Exporting these lets a consumer that offers the
// evidence download spell its argument instead of re-declaring the union locally.
export type { AuditLogName, AuditEvidenceRange, AuditCheckpointsParams, PublishedCheckpoints, AuditCoverage } from './resources/audit';
export type { AnonymousSession } from './resources/session';
export type { RegistrationStatus } from './resources/registration';
export { AUDIT_LOG_NAMES, isAuditLogName } from './resources/audit';
export type { SubjectErased } from './resources/subjects';
export type { WriteJob } from './resources/write-jobs';
export { snapshotImportRefusals } from './resources/imports';
export type { IssuedCredentialCode } from './resources/users';

export type {
    Receipt,
    ReceiptSignal,
    ReceiptProof,
    RefusalReceipt,
    BindingReceipt,
    ValidationReceipt,
    ReceiptListParams,
    ReceiptListResponse,
} from './types/receipt';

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
    SpecDryRunOutcome,
    SpecDryRunUnknownCause,
    SpecDryRunReplayWindow,
    SpecDryRunFilter,
    SpecDryRunSubmitRequest,
    SpecDryRunSubmitResponse,
    SpecDryRunChangeBreakdown,
    SpecDryRunUnknown,
    SpecDryRunAffectedUser,
    SpecDryRunOperationalImplications,
    SpecDryRunReport,
    SpecDryRunJobProgress,
    SpecDryRunJobFailure,
    SpecDryRunJob,
} from './types/contracts';

// ── Internal types (for advanced composition / custom fetch clients) ───────
export type { FetchClientOptions, TokenInput } from './_internal/fetch-client';

// ── Request/response/error interceptors ────────────────────────────────────
export type {
    Interceptors,
    RequestInterceptorContext,
    ResponseInterceptorContext,
    ErrorInterceptorContext,
} from './_internal/interceptors';
