// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// Thin curated re-export over the openapi-typescript output.
// The request and response types are derived from the Zarel API's OpenAPI documents
// (runtime API and contract API), generated into src/generated/{runtime,contract}.ts,
// never edited by hand, and each release regenerates them from those documents. Resources import
// these aliases — never the raw `components['schemas'][...]` nesting — and
// return them UNWRAPPED (the transport strips the {success,data} envelope).
//
// Do not hand-edit the generated runtime.ts / contract.ts; they are regenerated from the
// OpenAPI documents. This file (hand-authored) maps schema names → stable
// SDK-facing aliases.
import type { components as ContractComponents } from './contract';
import type { components as RuntimeComponents } from './runtime';

type ContractSchema<K extends keyof ContractComponents['schemas']> = ContractComponents['schemas'][K];
type RuntimeSchema<K extends keyof RuntimeComponents['schemas']> = RuntimeComponents['schemas'][K];

// ── Contract plane ───────────────────────────────────────────────────────
export type AssistantTurnAcceptedPayload = ContractSchema<'ConversationTurnAccepted'>;
export type AssistantConversationTurnPayload = ContractSchema<'ConversationTurn'>;
export type RolePayload = ContractSchema<'RoleRecord'>;
export type RoleListPayload = RolePayload[];
// The two WRITE shapes, derived from the published schema like the payload. A role has no
// `label` on these routes, and the server refuses the key by name.
export type RoleCreatePayload = ContractSchema<'RoleCreate'>;
export type RoleWritePayload = ContractSchema<'RoleWrite'>;

export type ContractPolicyPayload = ContractSchema<'ContractPolicyRow'>;
export type ContractPolicyListPayload = ContractPolicyPayload[];

export type EntityPolicyPayload = ContractSchema<'EntityPolicyRow'>;
export type EntityPolicyListPayload = EntityPolicyPayload[];

export type LlmServicePolicyPayload = ContractSchema<'LlmServicePolicy'>;
export type LlmServicePolicyListPayload = LlmServicePolicyPayload[];

export type OwnerCeilingPayload = ContractSchema<'OwnerCeiling'>;

// ── Authorization grant WRITE bodies ─────────────────────────────────────────
// The request bodies of the grant write operations, one statement and one qualifier bag per
// grant family, plus the create body.
export type GrantStatementConfigPayload = ContractSchema<'ContractGrantStatementConfig'>;
export type GrantStatementRecordsPayload = ContractSchema<'ContractGrantStatementRecords'>;
export type GrantStatementFlowsPayload = ContractSchema<'ContractGrantStatementFlows'>;
export type GrantStatementLlmServicesPayload = ContractSchema<'ContractGrantStatementLlmServices'>;
export type GrantStatementMcpPayload = ContractSchema<'ContractGrantStatementMcp'>;
export type GrantStatementRuntimePayload = ContractSchema<'ContractGrantStatementRuntime'>;
export type GrantCreatePayload = ContractSchema<'ContractGrantCreateBody'>;
export type GrantQualifiersConfigPayload = ContractSchema<'ContractGrantQualifiersConfig'>;
export type GrantQualifiersRecordsPayload = ContractSchema<'ContractGrantQualifiersRecords'>;
export type GrantQualifiersFlowsPayload = ContractSchema<'ContractGrantQualifiersFlows'>;
export type GrantQualifiersLlmServicesPayload = ContractSchema<'ContractGrantQualifiersLlmServices'>;
export type GrantQualifiersRuntimePayload = ContractSchema<'ContractGrantQualifiersRuntime'>;

// ── Actions / flows WRITE bodies ────────────────────────────────────
// The request bodies of the action and flow writes.
export type ActionWritePayload = ContractSchema<'ContractActionWriteBody'>;
export type ActionPatchPayload = ContractSchema<'ContractActionPatchBody'>;
export type FlowWritePayload = ContractSchema<'ContractFlowWriteBody'>;
export type FlowPatchPayload = ContractSchema<'ContractFlowPatchBody'>;

// Contract-plane flows. `flows-contract.ts` re-exports these under their public names and
// declares no shape of its own.
export type ContractFlowPayload = ContractSchema<'ContractFlow'>;
export type ContractFlowStepPayload = ContractSchema<'ContractFlowStep'>;
// The nested families' WRITE shapes.
export type ContractFlowStepCreatePayload = ContractSchema<'FlowStepCreate'>;
export type ContractFlowStepWritePayload = ContractSchema<'FlowStepWrite'>;
export type ContractFlowOnCompletionCreatePayload = ContractSchema<'FlowOnCompletionCreate'>;
export type ContractFlowOnCompletionWritePayload = ContractSchema<'FlowOnCompletionWrite'>;
export type ContractFlowStepInlinePayload = ContractSchema<'ContractFlowStepInline'>;
export type ContractFlowOnCompletionPayload = ContractSchema<'ContractFlowOnCompletionEntry'>;
export type ContractFlowOnCompletionInlinePayload = ContractSchema<'ContractFlowOnCompletionInline'>;
export type ContractDeletedAckPayload = ContractSchema<'ContractDeletedAck'>;

// The treatment family: the treatment document, its rails, its vocabulary and its profiles.
export type ContractTreatmentPayload = ContractSchema<'ContractTreatment'>;
export type ContractTreatmentWritePayload = ContractSchema<'ContractTreatmentWrite'>;
export type ContractTreatmentRailsPayload = ContractSchema<'ContractTreatmentRails'>;
// The PATCH bodies. Every property nullable, because RFC 7396 reads `null` as a removal
// and it is the only way to clear a field; the replace bodies above forbid it.
export type ContractTreatmentPatchPayload = ContractSchema<'ContractTreatmentPatch'>;
export type ContractTreatmentRailsPatchPayload = ContractSchema<'ContractTreatmentRailsPatch'>;
export type ContractProfilePayload = ContractSchema<'ContractProfile'>;
export type ContractProfileWritePayload = ContractSchema<'ContractProfileWrite'>;
export type ContractProfileCreatePayload = ContractSchema<'ContractProfileCreate'>;
export type ContractTenantMetadataPayload = ContractSchema<'ContractTenantMetadata'>;
export type ContractTenantMetadataWritePayload = ContractSchema<'ContractTenantMetadataWrite'>;
// Its PATCH body: the same keys, at least one mutable key named, `domain: null` the removal.
export type ContractTenantMetadataPatchPayload = ContractSchema<'ContractTenantMetadataPatch'>;

// The contract singletons whose write bodies are published. WRITE ONLY, and deliberately: the
// three GETs still publish a bare `OkEnvelope`, so there is no read shape to alias yet and
// pretending otherwise would put a type on a response nothing binds.
export type ContractLlmWritePayload = ContractSchema<'ContractLlmWrite'>;
export type ContractLlmPatchPayload = ContractSchema<'ContractLlmPatch'>;
export type ContractTimezoneWritePayload = ContractSchema<'ContractTimezoneWrite'>;
export type ContractLabelWritePayload = ContractSchema<'ContractLabelWrite'>;
export type ContractLabelPayload = ContractSchema<'ContractLabel'>;
export type ContractLabelTablePayload = ContractSchema<'ContractLabelTable'>;
export type ContractLocalesPayload = ContractSchema<'ContractLocales'>;
export type ContractSchedulesPayload = ContractSchema<'ContractSchedules'>;
export type DeclaredSchedulePayload = ContractSchema<'DeclaredSchedule'>;
export type ContractLocaleFilePayload = ContractSchema<'ContractLocaleFile'>;
export type ContractLocaleFileResultPayload = ContractSchema<'ContractLocaleFileResult'>;
export type FlowPolicyPayload = ContractSchema<'FlowPolicyRow'>;

export type CapabilityPayload = ContractSchema<'CapabilityRecord'>;
export type CapabilityListPayload = CapabilityPayload[];
export type ConstraintPayload = ContractSchema<'ConstraintRecord'>;
export type ConstraintListPayload = ConstraintPayload[];
export type SchemaPayload = ContractSchema<'SchemaRecord'>;
export type SchemaListPayload = SchemaPayload[];
export type McpServerPayload = ContractSchema<'McpServerRecord'>;
export type McpServerListPayload = McpServerPayload[];
export type McpAllowedToolPayload = ContractSchema<'McpAllowedToolRecord'>;
export type McpAllowedToolListPayload = McpAllowedToolPayload[];
export type EventRulePayload = ContractSchema<'EventRuleRecord'>;
export type EventRuleListPayload = EventRulePayload[];

// The REQUEST side of the four flat collections (capabilities, constraints, schemas and
// process-model phases).
export type CapabilityCreatePayload = ContractSchema<'CapabilityCreate'>;
export type CapabilityWritePayload = ContractSchema<'CapabilityWrite'>;
export type ConstraintCreatePayload = ContractSchema<'ConstraintCreate'>;
export type ConstraintWritePayload = ContractSchema<'ConstraintWrite'>;
export type SchemaCreatePayload = ContractSchema<'SchemaCreate'>;
export type SchemaWritePayload = ContractSchema<'SchemaWrite'>;

// The REQUEST side of `mcp-servers`, its nested `allowed-tools` and `events/rules`,
// plus the two NESTED shapes their records carry, each published as its own named schema.
export type McpRetryPolicyPayload = ContractSchema<'McpRetryPolicy'>;
export type McpServerCreatePayload = ContractSchema<'McpServerCreate'>;
export type McpServerWritePayload = ContractSchema<'McpServerWrite'>;
export type McpAllowedToolCreatePayload = ContractSchema<'McpAllowedToolCreate'>;
export type McpAllowedToolWritePayload = ContractSchema<'McpAllowedToolWrite'>;
export type WebhookEventEffectPayload = ContractSchema<'WebhookEventEffect'>;
export type FlowEventEffectPayload = ContractSchema<'FlowEventEffect'>;
export type EventRuleEffectPayload = ContractSchema<'EventRuleEffect'>;
export type EventRuleWritePayload = ContractSchema<'EventRuleWrite'>;
export type EventRulePatchPayload = ContractSchema<'EventRulePatch'>;
export type RecordCreatedRulePayload = ContractSchema<'RecordCreatedRuleRecord'>;
export type RecordUpdatedRulePayload = ContractSchema<'RecordUpdatedRuleRecord'>;
export type RecordDeletedRulePayload = ContractSchema<'RecordDeletedRuleRecord'>;
export type StateTransitionedRulePayload = ContractSchema<'StateTransitionedRuleRecord'>;
export type SystemEventRulePayload = ContractSchema<'SystemEventRuleRecord'>;

// Batch.
export type BatchOperationPayload = ContractSchema<'BatchOperation'>;
export type BatchRequestPayload = ContractSchema<'BatchRequest'>;
export type BatchResponseItemPayload = ContractSchema<'BatchResponseItem'>;
export type BatchResponsePayload = ContractSchema<'BatchResponse'>;
// A batch sent again under its key: what the server reads back, with no `responses`.
export type BatchReplayPayload = ContractSchema<'BatchReplay'>;
export type BatchProposedReplayPayload = ContractSchema<'BatchProposedReplay'>;

// Drafts: a granular write edits the caller's draft, and only publishing it moves the contract.
export type DraftOpPayload = ContractSchema<'DraftOp'>;
export type ContractDraftPayload = ContractSchema<'ContractDraft'>;
// ADR-0151 D3 — the tenant's API keys (`/contract/identity/keys`).
export type ApiKeyPayload = ContractSchema<'ApiKey'>;
export type ApiKeyListPayload = ContractSchema<'ApiKeyList'>;
export type ApiKeyOnePayload = ContractSchema<'ApiKeyOne'>;
export type CreatedApiKeyPayload = ContractSchema<'CreatedApiKey'>;
export type ApiKeyCreatePayload = ContractSchema<'ApiKeyCreateRequest'>;
export type DraftPublishRequestPayload = ContractSchema<'DraftPublishRequest'>;
export type DraftPublishResponsePayload = ContractSchema<'DraftPublishResponse'>;
export type DraftPublishProposedResponsePayload = ContractSchema<'DraftPublishProposedResponse'>;

// Publications: every publication of the contract, proposed or live, and the decisions on one.
export type PublicationPayload = ContractSchema<'Publication'>;
export type PublicationDiffPayload = ContractSchema<'PublicationDiff'>;
/** A staged check's label in every locale, and one locale's: what the person it stops reads. */
export type AssistantCheckLabelsPayload = ContractSchema<'AssistantCheckLabels'>;
export type AssistantCheckLabelPayload = ContractSchema<'AssistantCheckLabel'>;
/** A staged check's label as a changeset holds it: `null` in a locale with none yet. */
export type AssistantStagedCheckLabelsPayload = ContractSchema<'AssistantStagedCheckLabels'>;
export type AssistantSessionSummaryPayload = ContractSchema<'AssistantSessionSummary'>;
/** A diff a preview answered, and the base a publication of what was reviewed sends back. */
export type PublicationPreviewPayload = ContractSchema<'PublicationPreview'>;
export type PublicationPlanPayload = ContractSchema<'PublicationPlan'>;
export type PublicationCasesPayload = ContractSchema<'PublicationCases'>;
export type PublicationCaseRunPayload = ContractSchema<'PublicationCaseRun'>;
export type PublicationCaseResultPayload = ContractSchema<'PublicationCaseResult'>;
export type PublicationChangePayload = ContractSchema<'PublicationChange'>;
export type PublicationStatusPayload = ContractSchema<'PublicationStatus'>;
export type SectionApprovalModePayload = ContractSchema<'SectionApprovalMode'>;
export type PublicationProposedPayload = ContractSchema<'PublicationProposed'>;
// A document published or applied again under its key: what the server reads back.
export type SpecPublishReplayPayload = ContractSchema<'SpecPublishReplay'>;
export type SpecPublishProposedReplayPayload = ContractSchema<'SpecPublishProposedReplay'>;
export type SpecApplyReplayPayload = ContractSchema<'SpecApplyReplay'>;
export type SpecApplyProposedReplayPayload = ContractSchema<'SpecApplyProposedReplay'>;
export type PublicationApproveRequestPayload = ContractSchema<'PublicationApproveRequest'>;
export type PublicationDecisionRequestPayload = ContractSchema<'PublicationDecisionRequest'>;
export type PublicationApproveResultPayload = ContractSchema<'PublicationApproveResult'>;
export type PublicationActivateResultPayload = ContractSchema<'PublicationActivateResult'>;
export type AwaitedRecordsPayload = ContractSchema<'AwaitedRecords'>;

// Entities. These point at the schemas the entity routes answer.
/**
 * The field-type vocabulary, as the contract plane PUBLISHES it.
 *
 * The contract API's OpenAPI document carries it as an enum, kept equal to the field types a
 * contract accepts. It is exported so a consumer can name a field type without restating the
 * union.
 */
export type ContractFieldTypeName = ContractSchema<'ContractFieldTypeName'>;

export type EntityFieldRefPayload = ContractSchema<'ContractEntityFieldRef'>;
export type EntityFieldPayload = ContractSchema<'ContractEntityField'>;
export type EntityFieldListPayload = ContractSchema<'ContractEntityFieldList'>;
export type EntitySummaryPayload = ContractSchema<'ContractEntitySummary'>;
export type EntityListPayload = ContractSchema<'ContractEntityList'>;
export type EntityPayload = ContractSchema<'ContractEntityDetail'>;
export type EntityRecordPayload = ContractSchema<'ContractEntityRecord'>;
export type EntityFieldRecordPayload = ContractSchema<'ContractEntityFieldRecord'>;
export type FieldTransitionPayload = ContractSchema<'ContractFieldTransition'>;
// ── Field transition WRITE bodies ────────────────────────────────────────────
// The server validates these bodies with the same rules a contract publish applies.
export type FieldTransitionCreatePayload = ContractSchema<'ContractFieldTransitionCreateBody'>;
export type FieldTransitionWritePayload = ContractSchema<'ContractFieldTransitionWriteBody'>;
export type FieldTransitionPatchPayload = ContractSchema<'ContractFieldTransitionPatchBody'>;

// The REQUEST side of the same family. The bodies are CLOSED: a key they do not declare is
// refused.
export type EntityCreateBodyPayload = ContractSchema<'ContractEntityCreateBody'>;
// PUT and PATCH are DIFFERENT bodies, not one shared shape: a replace REQUIRES every mutable
// key. No read on this surface returns everything (none carries an entity's `checks` or a
// field's `position`/`transitions`), so clear-by-omission would destroy state a caller cannot
// see — the keys are required instead, and `null` clears explicitly.
export type EntityReplaceBodyPayload = ContractSchema<'ContractEntityReplaceBody'>;
export type EntityPatchBodyPayload = ContractSchema<'ContractEntityPatchBody'>;
export type EntityFieldCreateBodyPayload = ContractSchema<'ContractEntityFieldCreateBody'>;
export type EntityFieldReplaceBodyPayload = ContractSchema<'ContractEntityFieldReplaceBody'>;
export type EntityFieldPatchBodyPayload = ContractSchema<'ContractEntityFieldPatchBody'>;

// ── Runtime plane ──────────────────────────────────────────────────────────
export type RoleAssignmentPayload = RuntimeSchema<'RoleAssignment'>;
export type RoleAssignmentListPayload = RoleAssignmentPayload[];

// Flows. These are the `data` of `/runtime/flows/*`. `types/flows.ts` re-exports these
// under their public names; it declares no shape of its own.
// State machine. The published shapes of state-machine instances, events and transition
// requests, including the `ApprovalRequestStatus` vocabulary.
export type StateMachineInstancePayload = RuntimeSchema<'StateMachineInstance'>;
export type StateMachineEventPayload = RuntimeSchema<'StateMachineEvent'>;
export type ApprovalRequestPayload = RuntimeSchema<'ApprovalRequest'>;
export type ScheduleActivityPayload = RuntimeSchema<'ScheduleActivity'>;
export type ApprovalRequestStatusPayload = RuntimeSchema<'ApprovalRequestStatus'>;
export type StateMachineInstanceListPayload = RuntimeSchema<'StateMachineInstanceList'>;
export type StateMachineEventListPayload = RuntimeSchema<'StateMachineEventList'>;
export type ApprovalRequestListPayload = RuntimeSchema<'ApprovalRequestList'>;
// The REQUEST side of the same operation. It has no `resolved_by` or `resolved_at`: the server
// records who resolved a request and when, and refuses those keys.
export type ApprovalRequestResolveBodyPayload = RuntimeSchema<'ApprovalRequestResolveBody'>;

// Imports. The `data` of `POST /runtime/imports/snapshot`; a bulk import answers its job (`WriteJob`), whose `result` is a list of these.
export type WriteJobItemResultPayload = RuntimeSchema<'WriteJobItemResult'>;

// ── Conversation WRITE bodies ────────────────────────────────────────────────
// `session_key` is required on send; the route answers 400 without it.
export type ConversationSendBodyPayload = RuntimeSchema<'ConversationSendBody'>;
// A decision on the confirmation a turn left pending: `session_key` + `confirm` | `decline`.
export type ConfirmationDecisionBodyPayload = RuntimeSchema<'ConfirmationDecisionBody'>;
// The confirmation a turn left pending, as a turn's reply carries it (never the token).
export type ConversationPendingConfirmationPayload = RuntimeSchema<'ConversationPendingConfirmation'>;
export type ConversationTurnResponsePayload = RuntimeSchema<'ConversationTurnResponse'>;
// A turn that kept the person's turn and is worked after the answer (`202`).
export type ConversationTurnAcceptedPayload = RuntimeSchema<'ConversationTurnAccepted'>;
export type ConversationTurnPayload = RuntimeSchema<'ConversationTurn'>;
// An answered turn's answer, whole, as it was stored when the turn settled.
export type ConversationTurnAnswerPayload = RuntimeSchema<'ConversationTurnAnswer'>;
export type ConversationTurnReplayPayload = RuntimeSchema<'ConversationTurnReplay'>;
export type ConversationPendingApprovalPayload = RuntimeSchema<'ConversationPendingApproval'>;
export type ConversationDebugPayload = RuntimeSchema<'ConversationDebug'>;
// A person-run server a turn's call was refused for until the caller connects to it (ADR-0152 D4).
export type ConversationConnectionRequiredPayload = RuntimeSchema<'ConversationConnectionRequired'>;
export type ConversationSessionCreateBodyPayload = RuntimeSchema<'ConversationSessionCreateBody'>;

// ── Subscriptions, callbacks, approval requests ────────────────────────────
// A subscription `secret` must be a string. On an approval-request create, `flow_instance_id`,
// `instance_id` and `required_roles` are chosen by the server and refused if sent.
export type EventSubscriptionCreateBodyPayload = RuntimeSchema<'EventSubscriptionCreateBody'>;
export type EventSubscriptionPatchBodyPayload = RuntimeSchema<'EventSubscriptionPatchBody'>;
export type FlowCallbackResolveBodyPayload = RuntimeSchema<'FlowCallbackResolveBody'>;
export type ApprovalRequestCreateBodyPayload = RuntimeSchema<'ApprovalRequestCreateBody'>;

export type FlowInstancePayload = RuntimeSchema<'FlowInstance'>;
export type FlowEventPayload = RuntimeSchema<'FlowEvent'>;
export type FlowEventKindPayload = RuntimeSchema<'FlowEventKind'>;
export type FlowCallbackPayload = RuntimeSchema<'FlowCallback'>;
export type RefusalListPayload = RuntimeSchema<'RefusalList'>;
export type RefusalGroupPayload = RuntimeSchema<'RefusalGroup'>;
export type RefusedWriteCasePayload = RuntimeSchema<'RefusedWriteCase'>;
export type RefusedWriteCaseBodyPayload = RuntimeSchema<'RefusedWriteCaseBody'>;
export type SettledFlowCallbackPayload = RuntimeSchema<'SettledFlowCallback'>;
export type FlowCallbackStatusPayload = RuntimeSchema<'FlowCallbackStatus'>;
export type EventDeliveryPayload = RuntimeSchema<'EventDelivery'>;
export type HealthPayload = RuntimeSchema<'Health'>;

// SSE event types for `client.runtime.events.stream` / `.iterate`.
export type SseConversationTurnCreatedPayload = RuntimeSchema<'RuntimeSseConversationTurnCreatedPayload'>;
export type SseConversationTurnCreatedData = RuntimeSchema<'RuntimeSseConversationTurnCreatedData'>;
