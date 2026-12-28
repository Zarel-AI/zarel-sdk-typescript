// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
export { ConversationResource, type ConversationAsked, type ConversationSettled, type ConversationSettledAnswer, type SettleOptions } from './conversation';
export { ToolsResource } from './tools';
export { RecordsResource } from './records';
export { StateMachineResource } from './state-machine';
export { ApprovalRequestsResource } from './approval-requests';
export { ApprovalNoticesResource } from './approval-notices';
export { EntitiesResource } from './entities';
export { SpecResource } from './contracts';
export type { PromotionOptions } from './contracts';
export { RoleAssignmentsResource } from './role-assignments';
export { SubjectsResource } from './subjects';
export { UsersResource } from './users';
export { EventsResource } from './events';
export { ImportsResource } from './imports';
export { FlowsResource } from './flows';
export { SystemResource } from './system';
export { RolesResource } from './roles';
// LLM services, LLM and embedding credentials, conversation sessions.
export { LlmServicesResource } from './llm-services';
export type { LlmService, LlmServicesListResponse, LlmServiceResponse, LlmServiceScope, LlmServiceQuery } from './llm-services';
export {
    CredentialsResource,
    type CredentialSlot,
    type CredentialBodyField,
    type CredentialKind,
    type CredentialWriteShapes,
    type CredentialBodyOf,
    type CredentialOf,
} from './credentials';
export { LlmCredentialsResource } from './llm-credentials';
export type {
    LlmCredentialMetadata,
    LlmCredentialListEntry,
    LlmCredentialsListResponse,
    LlmCredentialResponse,
    // BOTH ARMS, mirroring the embedding block below. The union alone leaves a caller unable
    // to name the shape they are building.
} from './llm-credentials';
export { EmbeddingCredentialsResource } from './embedding-credentials';
export type {
    EmbeddingCredentialMetadata,
    EmbeddingCredentialsListResponse,
    EmbeddingCredentialResponse,
} from './embedding-credentials';
export { ChannelCredentialsResource } from './channel-credentials';
export type { ChannelCredentialMetadata } from './channel-credentials';
export { McpCredentialsResource } from './mcp-credentials';
export { McpConnectionsResource } from './mcp-connections';
export { RefusalsResource } from './refusals';
export type { RefusalList, RefusalGroup, RefusalListParams, RefusedWriteCase, RefusedWriteExpectation } from './refusals';
export { ChannelLinksResource } from './channel-links';
export type { McpConnection, McpConnectionStart, McpConnectionCallbackInput } from './mcp-connections';
export { IdentityUpstreamCredentialsResource } from './identity-upstream-credentials';
export type {
    IdentityUpstreamCredentialMetadata,
    IdentityUpstreamCredentialsListResponse,
    IdentityUpstreamCredentialResponse,
} from './identity-upstream-credentials';
export type {
    McpCredentialMetadata,
    McpCredentialsListResponse,
    McpCredentialResponse,
} from './mcp-credentials';
export { ConversationSessionsResource } from './conversation-sessions';
export type { ConversationSessionCreateInput, ConversationSessionResponse, ConversationSessionEnvelope, ConversationScope } from './conversation-sessions';
export { AuthorizationResource } from './authorization';
export { authorizationOperationSuffix } from './authorization-operation-ids';
export type { AuthorizationGrant, AuthorizationGrantCreate, AuthorizationQualifiers, AuthorizationStatement, RoleAuthorization, AuthorizationOfRoles } from './authorization';
export { grantQualifiers } from './authorization';
