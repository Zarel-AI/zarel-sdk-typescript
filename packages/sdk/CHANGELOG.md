# Changelog — `@zarel-ai/sdk`

## 0.9.0 — unreleased

MINOR, AND BREAKING: before 1.0 a minor is what carries a break, and `^0.8.0` does not take it.

### Changed (breaking) — every credential is written through one door

`client.runtime.credentials.put(kind, name, body)` and `.delete(kind, name)` (`PUT` / `DELETE
/runtime/credentials/{kind}/{name}`, `setCredential` / `deleteCredential`) write a credential of every kind. The body is
the credential as the slot's `fields` name it, sent as is (an LLM or embedding service's `baseURL`, as the wire spells it),
so a client that renders the catalogue writes a kind it has never heard of. It is typed per kind: `CredentialKind`,
`CredentialBodyOf<K>`, `CredentialOf<K>` and `CredentialWriteShapes` are exported.

The six per-kind writers are gone, with the routes they called: `put` and `delete` of `runtime.llm.credentials`,
`runtime.embeddings.credentials`, `runtime.mcpServers.credentials`, `runtime.identity.upstreamCredentials`,
`runtime.channelCredentials` and `runtime.payments.credentials`, and their input types (`LlmCredentialPutInput`,
`LlmApiKeyCredentialInput`, `LlmAwsCredentialInput`, `EmbeddingCredentialPutInput`, `EmbeddingApiKeyCredentialInput`,
`EmbeddingAwsCredentialInput`, `McpCredentialPutInput`, `IdentityUpstreamCredentialPutInput`, `ChannelCredentialPutInput`,
`PaymentCredentialInput`). Each kind's `list()` and `get()` stay. Migrate `runtime.llm.credentials.put(name, { apiKey,
baseUrl })` to `runtime.credentials.put('llm_service', name, { apiKey, baseURL })`, and likewise per kind.

### Changed — answering a flow callback is a grant of its own, and its answer carries no run state

`client.runtime.flows.callbacks.resolve()` (`FlowsResource.resolveCallback`, `PATCH /runtime/flows/callbacks/{id}`)
now answers a `SettledFlowCallback`: every field of `FlowCallback` but `flow_state` (`FlowCallbackResolveResponse`;
both exported). Read a callback's `flow_state` with `getCallback()` or `listCallbacks()`. The run's starter answers
it as before; anyone else needs the new `answer_flow_callbacks` system action — the grant of the API key an external
system answers an `event_request` with — and is refused `403 answer_flow_callbacks_required` without it. `view_flows`
still reads callbacks and runs, and no longer answers them. `ContractGrantActionSystem` gains `answer_flow_callbacks`.

### Added — the credential catalogue

`client.runtime.credentials.list()` (`GET /runtime/credentials`, `listCredentialSlots`) answers one `CredentialSlot` per
credential the tenant's published contract needs, of every kind (`llm_service`, `embedding_service`, `channel`,
`payment_service`, `identity_upstream`, `mcp_server`), then one per stored credential whose declaration is gone. A slot
carries the declaration (its provider, transport or MCP `auth`), the fields a write takes (`CredentialBodyField`: name,
secret, optional) or the `set_refusal` code the write would answer, and the stored credential masked. A client that kept
its own table of what each kind or transport takes reads it here instead.

### Changed — a channel whose transport takes no credential is a `409`

A write of such a channel's credential is refused `409 CHANNEL_TAKES_NO_CREDENTIAL` (it was
`400 INVALID_CREDENTIAL`), the code the catalogue names for it.

### Added — a payments service's credential is listed, read and removed

`client.runtime.payments.credentials` offers `list()` and `get(service)`, as every other credential resource does
(`listPaymentCredentials`, `getPaymentCredential`); it is written and removed through the credential door above.
`PaymentCredentialsResource` and `PaymentCredentialMetadata` are exported from the root.

### Changed — a channel's handshake token is a secret in the catalogue

A transport's `verify_token` (WhatsApp's: the token Meta presents when it verifies the webhook address) is a secret: the
credential catalogue (`runtime.credentials.list()`) lists that field of a `channel` slot with `secret: true`, where it was listed as a
plain setting, so a client that renders the catalogue asks for it without showing it. It is sealed as before, and handed back to no
read.

### Added — flow callbacks filtered by run and status

`client.runtime.flows.callbacks.list()` (`FlowsResource.listCallbacks`) takes `flowInstanceId` and `status`
(`FlowCallbackStatus`, exported): the server narrows the read, so a run's page no longer fetches every callback of
the tenant. A `flowInstanceId` that is not a UUID, or a status outside the vocabulary, is refused `400`.

### Changed (breaking) — a declaration says who produced it: `producer`, not `is_system` and `is_owner`

An entity of the list and the detail, and a role, answer `producer` (`Producer`: `tenant`, `capability`, `platform`, `parent` or
`derived`) in place of `is_system` and `is_owner`. A write body that echoed `is_system` or `is_owner` back sends none; the role's read-only
members are `producer`, `assumable`, `created_at` and `updated_at`. A contract's `entities[].records` names the one writer of the
entity's records and whether it holds at most one record (`ContractEntityRecords`).

### Changed (breaking) — a provider and a template category are slugs the deployment installs, not closed lists

`LlmServiceProvider` is gone, `LlmService.provider` is a `string`, and so is the `category` of `ChannelDirectiveTemplate` and
`ChannelTemplateState` (it was `'utility' | 'marketing' | 'authentication'`). Which provider or category a contract may name is
what the deployment installs, and a publish judges it.

### Changed (breaking) — a birth sets up no service and no credential: `lendLlmService`

`BirthSetupRequest` takes a contract (shipped or read from a `source`) and `data`. `services`, `credentials`, `BirthSetupLlmService`,
`BirthSetupCredential` and `BirthSetupResponse.credentials_written` are gone. A tenant's parent lends it an LLM service with
`client.platform.tenants.lendLlmService(tenant, service, LendLlmServiceRequest)` (the service, the roles that may `use` it and its
credential; sent again, it converges) and takes it back with `withdrawLlmService`.

### Changed (breaking) — an identity upstream's registration is its client id and secret

The registration written through the credential door, `runtime.credentials.put('identity_upstream', name, { client_id, client_secret })`,
takes `client_id` as well as `client_secret`, and the masked metadata answers `client_id`, which is public. `McpCredentialMetadata.client_id` is the client id of a person-run server's
registration, or `null` for a tenant-run server's bearer token.

### Changed — a publish refuses a locale sidecar that names what the contract does not declare

Every locale's sidecar must validate atomically and name only what the contract declares; an invalid one refuses the publish (`422`)
where a locale other than the canonical one used to fail soft with a warning.

### Changed — a refused role assignment in a snapshot import says whom it was for

`snapshotImportRefusals` names the item's `principal` and each role it did not grant with the refusing rule's code
(`WriteJob` result items carry `principal` and `refusals`).

### Added — the sign-in opens in the person's language and theme

`IdentityClient.authorizationRequest` takes `uiLocales` (`ui_locales`) and `theme` (`light`, `dark` or `system`).

## 0.8.0 — 2026-12-13

MINOR, AND BREAKING: before 1.0 a minor is what carries a break, and `^0.7.0` does not take it.

### Changed (breaking) — Node 22.12 or later

`engines.node` is `>=22.12.0` (it was `>=18.0.0`). The public packages support Node 22 and later only, and their CI tests Node 22 and 24.

### Added — the webhook verifier and the tenant address builders, free of the environment

`@zarel-ai/sdk/webhooks` exports `verifyWebhookDelivery` (constant-time, bound to the delivery id and the body, within a 300 s tolerance),
`signWebhookDelivery` and the header names `WEBHOOK_SIGNATURE_HEADER` and `WEBHOOK_DELIVERY_ID_HEADER` with their lower-case spellings. It is a
subpath because it needs `node:crypto` and the root is also read by browsers. The root exports `buildRuntimeApiBaseUrl`,
`buildContractApiBaseUrl`, `buildTenantSubdomainOrigin`, `buildTenantAdminOrigin`, `buildTenantIdentityOrigin`, `buildSubdomainOrigin`,
`buildSubdomainOriginPattern`, `getBaseDomain` and `getApiPathPrefix`: each takes the installation as a `TenantAddressing`
(`baseDomain`, and optionally `protocol` and `apiPathPrefix`) and reads no `process.env`.

### Removed (breaking) — `runtime.llm.included`, and a contract's `uses: included` service (spec 20261209-183323)

`client.runtime.llm.included.get()`, `LlmIncludedResource`, `IncludedLlmModel` and `IncludedLlmWindowUsage` are gone with
`GET /runtime/llm/included`: the engine includes no model. A contract's LLM service is one shape (`provider`, `model`, its
own credential) and may declare `caps: [{ measure: tokens, window: day | month, max }]`, what it may spend before the turn
moves to the next service.

### Removed (breaking) — the model surface's unread knobs

`ContractTreatment*` lose `response_instructions`, `base_response_rules` and `data_integrity_rules` (use `instructions`, which now carries every tenant rule) and `output.schema_ref`; `ContractLlm*` lose `temperature` and `max_tokens` (a service keeps its own); `LlmCapabilityConfig` loses `temperature` and is closed; a quota entry's eight `max_*_per_*` keys are one `caps` list of `{ measure, scope, window, max }`.

### Changed (breaking) — a field's `constraints` is closed per type, and a field replace states `field_type`

`contract.entities.fields(e).put()` requires `field_type`, the stored one, and the create and replace inputs are a union of seven
shapes keyed by it. `constraints` is no longer an open bag: each shape carries only the keys of its type (a typo such as
`max_lenght` no longer compiles and was a 400). The patch input keeps `field_type` optional and types `constraints` as the union of
every shape's keys, with `minimum` and `maximum` a number or a `HH:mm:ss` string.

### Removed — `contract.skills`, and the contract language's `entity_action` capability, `approvals:` root, `ref` field types and transition `approval.roles` (breaking)

`contract.skills` is gone with the `skills:` section, and a flow step names the action it runs in `action` (a step keeps exactly one of
`capability` and `action`: the step create and patch inputs carry both, optional) where it named a wrapper capability of type
`entity_action`.

### Removed — `runtime.system.metrics()` and `MetricsResponse`

`GET /metrics` was a `501` placeholder that no plane's binary served beyond a stub, published as `200` in both documents. The
operation is gone from both, and so is the method.

### Changed — the contract assistant's `conversationSend` answers `202`, and its wait is `settled`

`contract.assistant.conversationSend` answers `AssistantTurnAccepted` (`session_key`, `turn_number`, `state: 'pending'`) once the
person's turn is kept; the answer is read from the settled turn. The exported `AssistantTurn` type is gone. New: `listTurns`,
`streamEvents`, `settled` (the wait the runtime plane's `conversation.settled` is) and `ask` (send, then settle).
`@zarel-ai/react`'s `ConversationFetcher.getSession` and `subscribeTurns` take the conversation's `scope`, and
`ConversationProvider` takes `onSessionGone`.

### Added — the identity client

`IdentityClient` is the one OpenID Connect client of a public client of a tenant's identity provider: authorization code with
PKCE (`authorizationRequest`, `exchangeCode`), `refresh`, `revoke`, the device grant (`requestDeviceAuthorization`,
`pollDeviceToken`) and `endSessionUrl`. It holds no state, takes its transport as `fetch`, and reads a refusal by its RFC 6749
code (`IdentityRefusal.code`); a provider that cannot be reached is `IdentityUnreachable`. Also exported: `TokenSet`,
`DeviceAuthorization`, `DEVICE_CODE_GRANT`. The SDK now covers the planes and the tenant's identity provider.

### Changed — `tools.call` takes an `Idempotency-Key` for the tools that hold one

`assign_role`, `set_role_expiry`, `revoke_role` and `recompute_entity` are carried out through the write boundary as their REST
twins are, so `POST /runtime/tools/call` answers their twin's status and body (`201`, `202` with the job, a refusal, a replay
with `deduplicated: true`), not `200 { result }`. `client.runtime.tools.call(tool, parameters, { idempotencyKey })` sends the
key (64 lowercase hex characters) and may then be retried; without one it is sent once, and the SDK mints none, because every
other tool is proxied and a key sent for it is refused `400 idempotency_key_not_honoured`. Breaking for a reader of `result` from
one of the four tools, and for a client that sent a key on every `tools/call`.

### Added — the included model and what is left of its bound

`client.runtime.llm.included.get()` answers `{ service_name, provider, model, usage: { day, month } }` from
`GET /runtime/llm/included`, each window `{ cap, consumed, remaining }` in tokens, or `null` without `manage_credentials`,
with no included service declared, or where the installation includes no model.

### Changed — `records.bulk` answers its job, and an item's result holds no record

`POST /runtime/records/{entity}/bulk` creates a job and answers `202`, as a recompute does, so `client.runtime.records.bulk()`
returns a `WriteJob`, read again with `client.runtime.jobs.get(job.id)`. What each item came to is the job's `result`:
`{ index, status, record_id?, error_code?, error? }`, where `record_id` replaces `items[].record` and a refusal is its code and
a fixed sentence, never its words, which can quote a value. `BulkImportResponse`, `BulkImportResult` and the
`imported_count`/`failed_count`/`skipped_count`/`success` totals are gone; read them from the job's `succeeded` and `failed`.
Sent again under its `Idempotency-Key`, the import answers its first job (`deduplicated: true`) and no longer `409`.

### Added — every role's grants in one request

`client.contract.authorization.listAll()` answers `{ roles: [{ role, grants }] }` from `GET /contract/authorization`,
each grant as `list(role)` answers it, in one read whatever the number of roles. A role that holds no grant is not
listed. Reading them role by role costs `1 + |roles|` requests.

### Changed — a flow's turn answers its steps on `flow_steps`

A turn a flow run answered carries the steps that run completed and skipped as `flow_steps: { completed, skipped }`
(`ConversationFlowSteps`), on the synchronous turn body and on a settled turn's `answer`, which `conversation.settled`
answers. `data.completed_steps` and `data.skipped_steps` are gone: `data` holds only `flow_state`, which a stored
turn never keeps. Breaking for a reader of `data.completed_steps` or `data.skipped_steps`.

### Added — an LLM service answers its label

`runtime.llm.services.list` and `get` answer each service's `label`, the one the contract's semantic plane declares
for it (`llm_services.<name>.label` in a locale sidecar), in the request's locale, falling back to the canonical
locale and then to `name`, and its `description` when the contract declares one. `name` stays the value a session's
pin and a turn's override send. `LlmService` also types `confidence_threshold`, which the catalog already answered.

### Changed — `HealthResponse` names the service

`system.health()` answers the one `/health` body every binary of the platform writes: `{ status: 'healthy', service,
timestamp }`. On the runtime plane `service` is `'runtime-api'`, and `plane: 'runtime'` is gone; on the contract
plane the body was `{ status: 'ok', plane: 'contract' }` and is now `{ status: 'healthy', service: 'contract-api',
timestamp }`. Breaking for a reader of `plane`.

### Changed — a refused MCP connection names a published error type

`POST /runtime/mcp/connections/{namespace}` and its callback answer `MCP_AUTHORIZATION_SERVER_REFUSED` (`502`) with
`type: 'service_unavailable'`, one of the documented error types, in place of `upstream_error`, which no document
published; the `502` is now typed `ErrorResponse`. A callback sent again under its key while the first is still
running answers `409 idempotent_write_in_progress`, as before, which the SDK retries.

### Changed — an edit of a contract draft is sent again under its key

Every granular contract write that edits the caller's draft — the roles, skills, actions, capabilities, schemas,
constraints, phases, profiles, event rules, channels, MCP servers and their allowed tools, entities, fields,
transitions, flows, steps and on-completion handlers, the singleton sections and every authorization grant — declares
the `Idempotency-Key` header, so it is sent again under its key after a `5xx`, a timeout or a lost connection. An
attempt sent again once the first was recorded records nothing and answers `200` with the section it wrote as it now
stands (the read on the same path, a create's on the item its body names, over your draft), `deduplicated: true`, and
`data: null` when that section no longer stands. A create's operation types that `200` beside its `201`. The metadata
writes take no key. Breaking for an older client: 0.7 attaches a UUID `Idempotency-Key` to every `POST`, `PUT` and
`PATCH`, and these routes now refuse it `400 idempotency_key_invalid`.

### Changed — a bulk import and a snapshot import are sent again under their key

`bulkImportRuntimeRecords` and `runtimeImportsSnapshot` declare the `Idempotency-Key` header, so `runtime.records.bulk`
and `runtime.imports.snapshot` are sent again under their key after a `5xx`, a timeout or a lost connection. What an
import answers is a result per item or a set of counts the server does not keep, so an attempt sent again once the
first committed writes nothing and is refused `409 idempotent_write_answer_not_repeatable`, which the transport does not
retry: read the records you need. An import that committed nothing holds no key, and its retry runs. Breaking for an
older client: 0.7 attaches a UUID `Idempotency-Key` to every `POST`, and these routes now refuse it
`400 idempotency_key_invalid`.

### Changed — a synced entity's event is sent again under its key

`applySyncEvent` declares the `Idempotency-Key` header, so it is sent again under its key after a `5xx`, a timeout or a
lost connection. It keeps no ledger row: the event is deduped by its own `(source, id)`, and an attempt sent again is
answered the outcome the log holds, with `replayed: true`. Breaking for an older client: 0.7 attaches a UUID
`Idempotency-Key` to every `POST`, and this route now refuses it `400 idempotency_key_invalid`.

### Changed — a credential code's issue and an MCP connection's start are sent again under their key

`issueCredentialCode` and `startMcpConnection` declare the `Idempotency-Key` header, so `runtime.users.issueCredentialCode`
and `runtime.mcpConnections.start` are sent again under their key after a `5xx`, a timeout or a lost connection. Their
answer is a secret the server keeps only as a digest, so an attempt sent again once the first was carried out writes
nothing and is refused `409 idempotent_write_answer_not_repeatable`, which the transport does not retry: calling the
method again is a new request under a new key, and the code or start it issues voids the one before. Breaking for an
older client: 0.7 attaches a UUID `Idempotency-Key` to every `POST`, and these routes now refuse it
`400 idempotency_key_invalid`.

### Changed — a state-machine replay and a trace replay are sent again under their key

`runtimeStateMachineReplay` and `replayTrace` declare the `Idempotency-Key` header, so `runtime.stateMachine.replay`
and `runtime.traces.replay` are sent again under their key after a `5xx`, a timeout or a lost connection. Both write
nothing and keep no ledger row, so an attempt sent again is answered on the state as it then stands. Breaking for an
older client: 0.7 attaches a UUID `Idempotency-Key` to every `POST`, and these routes now refuse it
`400 idempotency_key_invalid`.

### Changed — a decision on a direct challenge is sent again under its key

`decideRuntimeConfirmation` declares the `Idempotency-Key` header, so `confirmations.decideConfirmation` is sent
again under its key after a `5xx`, a timeout or a lost connection. A decision the first attempt recorded decides
nothing again and answers `200` with `deduplicated: true` and the first decision's outcome, not
`404 CONFIRMATION_NOT_PENDING`. One sent while the write it confirmed is still being carried out answers
`409 idempotent_write_in_progress`, which the transport retries under the same key, honouring `Retry-After`, as it
retries a `5xx` of a write that declares the key; no other `409` is retried. `DirectChallengeDecision` types
`deduplicated`. Breaking for an older client:
0.7 attaches a UUID `Idempotency-Key` to every `POST`, and the route now refuses it `400 idempotency_key_invalid`.

### Changed — a conversation session is created and cleared again under its key

`createConversationSession` and `clearConversationSession` declare the `Idempotency-Key` header, so
`runtime.conversation.sessions.create` and `runtime.conversation.sessions.delete` are sent again under their key after
a `5xx`, a timeout or a lost connection. A create the first attempt carried out makes no second session and answers
`200` with `deduplicated: true` and the session it made. A clear answers what its first attempt did and writes nothing
more. Breaking for an
older client: 0.7 attaches a UUID `Idempotency-Key` to every `POST` and `DELETE`, and both routes now refuse it
`400 idempotency_key_invalid`.

### Changed — a person's MCP connection is finished and revoked again under its key

`finishMcpConnection` and `deleteMcpConnection` declare the `Idempotency-Key` header, so
`mcpServers.connections.finish` and `delete` are sent again under their key after a `5xx`, a timeout or a lost
connection. A finish the first attempt carried out answers `200` with `deduplicated: true` and the connection it
made, not `400 MCP_CONNECTION_CALLBACK_REFUSED` for the `state` it spent. One sent while the first attempt is still
exchanging the code finds no key held yet, and is still refused that `400`. `finish` is typed `McpConnection | null`
for the replay that finds that connection already revoked or replaced. A revoke the first attempt carried out
answers `204` and revokes nothing, not even a connection made since. Breaking for an older client: 0.7 attaches a
UUID `Idempotency-Key` to every `POST` and `DELETE`, and both routes now refuse it `400 idempotency_key_invalid`.

### Changed — a channel binding's verification is sent again under its key

`verifyChannelBinding` declares the `Idempotency-Key` header, so its operation table entry (`RUNTIME_OPERATIONS`)
is marked `idempotent`: a call made through the fetch client under that operation id is sent again under its key
after a `5xx`, a timeout or a lost connection. No resource method calls it yet. A verification the first attempt
carried out answers `200` with `deduplicated: true` and the binding as it now stands (`{ id }` for a caller who
may not read it), and the route refuses a key that is not 64 lowercase hex characters `400 idempotency_key_invalid`.

### Changed — a flow callback's resolution is sent again under its key

`resolveFlowCallback` declares the `Idempotency-Key` header, so `flows.resolveCallback` is sent again under its
key after a `5xx`, a timeout or a lost connection. A resolution the first attempt carried out answers `200` with
`deduplicated: true` and the callback it settled, never `409 CALLBACK_SETTLED`. Breaking for an older client: 0.7
attaches a UUID `Idempotency-Key` to every `PATCH`, and the resolution now refuses it `400 idempotency_key_invalid`.

### Changed — an approval request's raise and decision are sent again under their key

`createApprovalRequest` and `resolveApprovalRequest` declare the `Idempotency-Key` header, so
`approvalRequests.createApprovalRequest` and `resolveApprovalRequest` are sent again under their key after a `5xx`, a
timeout or a lost connection. A write the first attempt carried out answers `deduplicated: true` with the request as
it now stands — `200` where a raise's first answer was `201` — or, for a decision that closed the request `expired` or
`superseded`, the `409` it answered; never "not pending". Breaking for an older client: 0.7 attaches a UUID
`Idempotency-Key` to every `POST` and `PATCH`, and both now refuse it `400 idempotency_key_invalid`.

### Changed — a credential's set and delete are sent again under their key

`setLlmCredential`, `setEmbeddingCredential`, `setMcpCredential`, `setIdentityUpstreamCredential` and their four
`delete…Credential` operations declare the `Idempotency-Key` header, so a credential write is sent again under its key
after a `5xx`, a timeout or a lost connection. A set the first attempt carried out answers `200` with `deduplicated:
true` and the credential as it now stands, masked (`data: null` once it is gone); a delete answers `204` again.
Breaking for an older client: 0.7 attaches a UUID `Idempotency-Key` to every `PUT`, and a set now refuses it
`400 idempotency_key_invalid`. Each kind's `put` is typed `… | null` for that replay of a removed credential.

### Changed — an event subscription's create, patch and deactivate are sent again under their key

`createEventSubscription`, `patchEventSubscription` and `deactivateEventSubscription` declare the `Idempotency-Key`
header, so `events.subscriptions` writes are sent again under their key after a `5xx`, a timeout or a lost connection.
A write the first attempt carried out answers `200` with `deduplicated: true` and the subscription as it now stands
(`{ id }` for a deactivate), where a create's first answer was `201`. Breaking for an older client: 0.7 attaches a UUID
`Idempotency-Key` to every `POST` and `PATCH`, and a create and a patch now refuse it `400 idempotency_key_invalid`.

### Changed — a role assignment's grant, update and revoke are sent again under their key

`createRoleAssignment`, `updateRoleAssignment` and `deleteRoleAssignment` declare the `Idempotency-Key` header, so
`roles.assignments.create`, `update` and `delete` are sent again under their key after a `5xx`, a timeout or a lost
connection. A write the first attempt carried out answers `deduplicated: true` with the grant as it now stands: `200`
with the assignment, `202` with the approval request a grant still waits on, or `200` with `{ user_name, role_name }`
(always, for a revoke), where a grant's first answer was `201`. Breaking for an older client: 0.7 attaches a UUID
`Idempotency-Key` to every `POST` and `PATCH`, and a grant and an update now refuse it `400 idempotency_key_invalid`.

### Changed — a record create, update and delete are sent again under their key

`createRuntimeRecord`, `patchRuntimeRecord` and `deleteRuntimeRecord` declare the `Idempotency-Key` header, so a
record write that answers `5xx`, times out or loses its connection is sent again under the key the transport minted
for it. A write the first attempt carried out answers `200` with `deduplicated: true` and the record as it now stands
(`{ id }` for a delete), where a create's first answer was `201`. Breaking for an older client: 0.7 attaches a UUID
`Idempotency-Key` to every `POST` and `PATCH`, and these three now refuse it `400 idempotency_key_invalid`.

### Changed — an action dispatch's key is the `Idempotency-Key` header, and the client mints it in the server's shape (breaking)

`actions.dispatch` takes its key as `options.idempotencyKey`, sent as the `Idempotency-Key` header; `ActionDispatchParams`
has no `idempotency_key`, and the server refuses one in the body. A dispatch without one is sent under the key the
transport mints, which is now 64 lowercase hex characters (`IdempotencyKeySchema`) instead of a UUID the server refuses
`400 idempotency_key_invalid`. `dispatchAction` declares the header, so a dispatch that answers `5xx` or loses its
connection is sent again under its key, and a write the first attempt carried out answers `deduplicated: true`.

### Changed — a write is retried only when its operation declares `Idempotency-Key`

A `POST`, `PUT`, `PATCH` or `DELETE` that answers `408`, `429` or `5xx`, times out or loses its connection is
sent again only when its operation declares the `Idempotency-Key` header, whose server answers a replay with what
the first attempt answered, and carries the key; any other write is sent once and its failure thrown. A conversation
turn that answered `503` was sent up to four times, each a turn of its own unless a party token's body carried an
`idempotency_key`. A caller that sends a body `idempotency_key` (`actions.dispatch`, a party token's `conversation.send`)
may send the same request again itself: its server still dedupes on it. Reads are retried as before.
`OperationTraits` has a required `idempotent`, which the generated maps carry.

### Changed — `PublicationChange.human_summary` is `{ en, es }`, and a change of a rule is told by the rule's sentence (breaking)

`human_summary` is `{ en: string; es: string }`, every supported locale, instead of one English string. A check
(`entities/<entity>/checks/<check>`) and a transition (`entities/<entity>/fields/<field>/transitions/<from>:<to>`)
are compared whole, so a change of one is ONE change at the rule's path, never one per member (`…/checks/<check>/limit/max`),
and its summary is the rule's sentence on each side (`New rule at …: Refuses …`, `Rule changed at …. Before: … After: …`).
The first check of an entity added, or its last removed, is a change at that check's path, not at `…/checks`, and the
first transition of a field likewise at `…/transitions/<from>:<to>`, not at `…/transitions`. A rule that
cannot be put into words says so by its path, never by its expression; an entity or field added or removed whole is told
with the sentence of every rule it carries. Any other change keeps a fixed sentence per kind, naming the path, in each locale.

### Changed — a publication's diff is one diff over what it serves, and `PublicationChange.withheld` is `versioned` (breaking)

`PublicationDiff.changes` compares the whole contract a publish serves, so a change the version does not name (a
presentation, an LLM service's model, an identity upstream, a channel's template) is named beside one it does, at its
contract path (`llm/services/<name>/model`, `identity/upstreams/<name>/client_id`, `channels/<name>/templates/<id>:<version>`),
never at an `outside_version/...` path. `PublicationChange.withheld` is removed, and `versioned` says whether the version
covers the change: a versioned one is what approval judges. A label is a change of its own at
`labels/<locale>/<element type>/<element>[/<sub name>]` with its text on each side, where the `labels` change carried the two hashes.

### Changed — a publication's precondition is one base, `expected_base`, and `expected_hash` is gone (breaking)

`SpecPublishRequest.expected_hash` and `SpecApplyRequest.expected_hash` are replaced by `expected_base`: the `base` that
`contract.spec.diff` (now typed `PublicationPreview`, a `PublicationDiff` with `base`) or `contract.spec.snapshot()` (its
new `base`) answered. It is one token over the version, its labels and every row a document declares, so a labels-only or
presentation-only publication made since a preview refuses the apply `409 contract_hash_mismatch` instead of being
overwritten; a key issued meanwhile moves no base. `spec_hash` is still the version, and no publication takes it back.
A draft's `base_hash` is its `base`, and `contract.drafts.publish` takes `expected_base`; an assistant changeset's
`base_hash` is its `base`, `applyChangeset` takes `{ base }`, and a staleness 409 carries the re-seeded `base`.

### Changed — an API key is given no confirmation token: its guarded write is held for a person (breaking)

A `confirm` guard on a write made with an API key's token no longer answers `409 confirmation_required` with a token, and
a `confirmationToken` sent with such a write counts for nothing. The write is held for a person and answers
`409 pending_person_decision`: `ZarelAPIError.pendingDecision` (`PendingPersonDecision`: `id`, `prompt`, `guards`,
`expires_at`) says which, and `confirmation` is undefined. A person holding a role of every fired guard's `confirm_roles`
decides it with `client.runtime.confirmations`; the key cannot, and reads the outcome off the record. A guard that names
no `confirm_roles` refuses a key's write, `403 no_decider`. A person's token and its retry are unchanged.

### Changed — an action dispatch's `idempotency_key` writes once, and `notes` is gone (breaking)

`ActionDispatchParams.notes` is removed: the server read it nowhere, and now refuses a body carrying it `400 invalid_body`.
`idempotency_key` was an ignored string and is now 64 lowercase hex characters, refused otherwise. A write dispatched again
under one key by one actor, on one action and record, is carried out once: it answers `deduplicated: true` with the record
as it now stands, a field `ActionDispatchSuccessResponse` gains.

### Changed — a tenant's name is its address (breaking)

A tenant name carries `-` and never `_` (`TENANT_NAME_FORM` is now `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`), and it is the first
label of its hosts as it stands: `tenant: 'my-application'` is served at `my-application.zarel.ai`. A `tenant` carrying `_`
throws, naming no host.

### Removed — `tenantHostLabel` and `tenantNameFromHostLabel`

Nothing translates a name any more. `tenantNameOrNull(value)` answers a value when it is a tenant name, and `null` otherwise.
`adminHostOf`, `runtimeHostOf`, `identityHostOf` and `tenantHostBesidePlatform` keep their signatures.

### Changed — a publish that would change nothing writes nothing, and the diff answers the labels

`contract.spec.publish`, `contract.drafts.publish` and `contract.batch` answer `outcome`: `published`, or
`unchanged` where nothing was written and no publication recorded, with `spec_hash` the version in force.
`contract.spec.apply` answers `SpecApplyUnchangedResponse` for the same case: `applied: false` with no `publication`,
beside `SpecApplyProposedResponse`, so read `publication` to tell them apart. `PublicationDiff` carries
`base_labels_hash` and `proposed_labels_hash`, and it never reads empty over a publish that would change something,
before it is cut to the sections the caller may read: a labels-only edit is a change at each label it rewrites. A caller that only
wants to converge publishes, and checks nothing first.

## 0.7.0

MINOR AND NOT A PATCH. `UserToolCatalog.actions` keeps its type, so `tsc` says nothing about it — but `actions[]` means
something narrower than it did, and a consumer on `~0.6.0` reading this file has to be told that
taking this version changes what its buttons render. A silent behavioural break under a patch
label is the version most likely to be taken by a machine and least likely to be read.

### Added — a record write can state the version it was computed from

`runtime.records.getVersioned` answers a record and the version it was read at. `runtime.records.update`
and `.delete` take `{ expectedVersion }`, sent as `If-Match`: a version the record moved past rejects with
412 and writes nothing, and `details.current` is the record as it is now. Without it they behave as before.

### Changed — every grant write states the version it read (breaking)

`contract.authorization.put`, `.patch`, `.removeActions` and `.del` take a required last argument, the
`version` a read answered (`AuthorizationGrant.version`), sent as `If-Match`. A write from a version the
grant moved past rejects with 412 and writes nothing, and `details.current` is the grant as it is now.
`put` no longer creates: it rejects with 404, and `create` is the one verb that makes a grant.

### Fixed — a grant on `mcp/<namespace>/<tool>` can be read and written

`authorization.get`, `.put`, `.patch` and `.del` threw `unmapped operation` before any request on an MCP
on-path: they named an operation no document publishes.

### Added — `contract.authorization.edit(role, onPath, decide)`

Reads the grant through the caller's draft, sends what `decide` makes of it at that version, and when
another writer got ahead, reads and decides again, at most `GRANT_EDIT_ATTEMPTS` times.

### Changed — an SDK error's `message` is fixed text, and what the server said is `reason`

`ZarelAPIError.message`, `ZarelAuthError.message` and `ZarelTimeoutError.message` no longer carry a
server's words or a number: a server relaying one of these writes its `message` to a log, and a server's
words may quote what the request supplied. `ZarelAPIError.reason` is what the server answered,
`ZarelAuthError.reason` is what its 401 answered, and `ZarelTimeoutError.timeoutMs` is the limit. The new
`thrownTextOf(thrown)` is the text a person reads of any thrown value. `new ZarelAuthError(code, reason?)`
takes its code first.

### Added — `runtime.events.subscriptions.update`

The subscription merge PATCH, which runtime-api already served. Setting the key a subscription already
holds writes nothing, so a deployment can set its signing key on every run.

### Added — `UserVisibleAction.requires_named_action`

`true` on a create, update or delete that carries a named action: `records.create` / `.update` /
`.delete` on it answer `action_required`, and the verb is performed by dispatching one of
`dispatchable_actions`. Omitted otherwise.

### Changed — a `ZarelAPIError`'s `type`, `code` and `message` are always strings (behavioural)

An error body whose `error` was not the canonical object — `{"error": "insufficient_scope"}`, or
mcp-server's `{"error": "SSE not supported in stateless mode"}` — produced a `ZarelAPIError` whose
`type`, `code` and `message` were `undefined` although they are typed `string`. Every error body,
non-2xx or a 2xx `{success:false}`, is now read by one reader:

- a string `error` that is a token (an OAuth code, RFC 6749 §5.2) is the `code`, and its
  `error_description` the `message`; a string `error` that is a sentence is the `message`;
- a JSON-RPC integer `code` (`-32600`) is its decimal text;
- a top-level `message` is the `message` when the envelope carries none;
- an empty string counts as absent, and anything missing falls back to `unknown`, `UNKNOWN`,
  `HTTP <status>: <status text>` (`HTTP <status>: request failed` on a 2xx), and `requestId` to the
  response's `X-Request-Id`;
- `details` carries every top-level key the envelope does not occupy, on a `{success:false}`
  body too.

A `401` is still a `ZarelAuthError`; its message is now the OAuth `error_description` the MCP
route answers, where it was `HTTP 401: Unauthorized`. A refused API-key exchange reads its `code`
the same way, so an object envelope's `code` is no longer `UNKNOWN`.

### Changed — the catalogue's arrays are ordered by code unit (behavioural)

`actions`, `dispatchable_actions` and `transitions` were ordered by the server's default locale
collation, which varied with the host's ICU. They are now in UTF-16 code-unit order, the order a
bare `sort()` gives and `tool_names` already had: `Zeta` sorts before `alpha`.

### Changed — a write body's defaulted members are optional, and a tool's read names the members it always carries (a type)

`McpRetryPolicyWrite.max_attempts` / `.backoff_ms`, `McpToolInput.required`, `McpToolCheck.expression`
/ `.effect` and `ChannelTemplate.variables` were typed REQUIRED because the document published a
`default` on each, which openapi-typescript reads as "always present"; a caller had to send keys the
routes default. They are now optional, with the default stated in their description. The
read is split from the write: `McpAllowedToolRecord.inputs[]` is `McpToolInputRecord` (`required`
always present) and `.checks[]` is `McpToolCheckRecord` (`expression` and `effect` always present),
so nothing a read carries became optional.

### Changed — `contract.events.rules.patch()` refuses a `null` on a column the rule's `on` does not declare (behavioural)

A `null` on a column the stored rule's `on` does not declare — `flow` on a `record.created` rule,
`condition` on an `approval.requested` one — answered 200 and wrote nothing. It now answers 422
naming the stored `on`. `EventRulePatch`'s `field`, `from` and `to` are now `string | null`: an
`approval.*` rule declares them optional, and moving one from `field` to `verb` clears `field` in
the same patch, which the route accepted and the type refused.

### Changed — a record's state machine is answered only to a caller who may read the record (behavioural, and a type)

`runtime.stateMachine.instances` and `.events`, `list()` and `get()`, answered every instance and
event of the tenant to any runtime caller. They now answer only those of records the caller may read: a
`read` grant on the entity, and with an owner-only one, its own records. Any other is absent from a
list and a 404 by id, and `runtime.stateMachine.replay()` of one answers no events. A transition `ApprovalRequestItem`'s
`current_state` is now OPTIONAL: it and `reason` are present only to a caller who may read the
record. A request's deciders and originator read the request, not its record.

### Changed — `runtime.records.bulk()` creates each item as `create()` does (behavioural)

Each item is created through the same REST create seam as `runtime.records.create()`. An item of an
entity whose create is governed by a named action fails with the `action_required` message, where it
used to be admitted under that action. A created item's `record` is the record as `create()` answers
it (`created_at`, `owner_name`, ISO dates), or `{ id }` to a caller who may not read it. The decision
log records each item as proposed through the API rather than by the model.

### Changed — a write answers `{ id }` only to a caller who may not read the row (behavioural)

`runtime.records.create()`, `runtime.records.update()`, `runtime.actions.dispatch()` of a `create`
or `update` action (and `POST /runtime/channel-bindings/{id}/verify`, which the SDK does not wrap)
answered every field of the row they wrote, whatever the caller's `read` grant. A caller with no `read` on the entity, or an owner-only
`read` and another owner's row (an `update` grant wider than the `read` one, a create that names
another `owner_name`), now receives `{ id }`: which row was written, and nothing of it. A consumer
that read fields off the answer reads them from what it sent, or `get()`s the row if it may.

### Changed — `contract.flows.create()` refuses a live name with 409 (behavioural)

`POST /contract/flows` replaced an existing flow of the same name and answered 201, as if it had
created it. It now answers 409 and leaves the stored flow as it was, as `contract.skills.create()`
does; a deleted name is created again. `contract.flows.update()` (`PUT`) is the verb that replaces.
Neither writes the flow's authorization policies any more: a save through either used to revoke them.

### Changed — a records grant of no field reads back as `fields: []` (behavioural)

`contract.authorization.list()`, `.get()` and every grant write's answer return a records statement
stated with `fields: []` as `{ <action>: { fields: [] } }`. They used to return the bare action,
which reads as every field, while the server enforced it as none — so a consumer that wrote back
what it read (a PATCH of a sibling action, a PUT of the rest after a revoke) widened the grant to
every field. An absent `fields` still means every field.

### Changed — `contract.entities.list()` names an entity's fields only to a caller holding `entities:read` (behavioural, and a type)

Each listed entity carried a `{name, type}` summary of its fields to any caller who could see the
entity, including one that `contract.entities.get()` refuses with 403. `ContractEntitySummary.fields`
is now OPTIONAL: it is present for a caller with `read` on the `entities` section and absent, never
empty, otherwise. The rest of the item (`name`, `label`, `is_system`, `record_count`) is unchanged.

### Changed — `contract.metadata.patch()` takes its own body, `ContractTenantMetadataPatch` (a type)

`patch()` took `ContractTenantMetadataWrite`, the PUT body. It now takes
`ContractTenantMetadataPatch`: the same keys, and the server refuses one that names neither `domain`
nor `spec_version` (an empty body, or only the `name` echo) with 400. The type does not hold that rule:
it renders as all-optional. `{ domain: null }` clears the domain, and `spec_version: null` is refused.

### Changed — `contract.entities.get()` needs the `entities:read` grant (behavioural)

It answers the same fields `contract.entities.listFields()` does, and now asks the same two
questions: a caller with no `read` on the `entities` section receives 403, where it used to receive
the whole schema of any entity it could see records of. An entity outside the caller's visible
catalog is still a 404.

### Changed — a contract edit that leaves an entity reference unresolved is refused (behavioural)

`contract.entities.update()`, `.replace()`, `.delete()`, `.addField()`, `.updateField()`,
`.deleteField()`, `contract.roles.delete()` and the other granular writes answer 400 when the
contract they would leave has a `references` target, an entity or field `display_field`, a
`default_sort` field or a transition role that names nothing, in the words a publish of that
contract would use. A delete that strands such a name is refused the same way.
`deleteRole`, `deleteEntity` and `deleteEntityField` now declare that 400.

### Changed — a contract edit that leaves an event rule unresolved is refused (behavioural)

`contract.events.rules.create()`, `.put()`, `.patch()`, `contract.flows.delete()` and the other
granular writes answer 400 when the contract they would leave has an event rule whose `entity`,
`flow`, `schedule` or `do[].start` names nothing, whose `as_role` is not `assumable`, whose
`state.transitioned` field or state the entity does not declare, or whose webhook `emit` another
rule already uses, in the words a publish of that contract would use. Deleting the flow a rule
starts, or the last transition of a field an `approval.requested` rule names, is refused the same
way. `deleteFlow` and `deleteFieldTransition` now declare that 400.

### Changed — a contract edit that leaves a flow, a capability or the process model unresolved is refused (behavioural)

`contract.flows.steps(flow).*`, `contract.capabilities.*`, `contract.actions.*`, `contract.schemas.*`,
`contract.processModel.*`, `contract.events.rules.delete()`, `contract.roles.delete()` and the other
granular writes answer 400 when the contract they would leave has a step naming a capability nobody
declares, a capability whose `action_ref`, `entity` or schema names nothing, a capability no step
uses, a step graph that does not resolve, a creating step stating `owner_name`, a headless flow no
rule starts or one reaching a confirm nobody could decide, an action on an absent entity, a phase
entry condition the entity cannot satisfy, a treatment
`schema_ref` naming no schema, or a quota on an absent role — in the words a publish of that
contract would use. A capability and the first step that uses it, or a headless flow and the rule
that starts it, are therefore written together, with `contract.batch`. `deleteAction`,
`deleteCapability`, `deleteSchema`, `deleteProcessModelPhase`, `deleteEventRule` and
`deleteFlowStep` now declare that 400.

### Added — `SkillWriteInput` is exported

The body `contract.skills.create()` and `.put()` take, so a consumer that edits a skill declaration
names it rather than restating it (`@zarel-ai/react`'s `SkillEdit` is this type).

### Removed — `UserVisibleTransitionTool.resolve_tool_name`

No tool decides an approval request any more: an approval is decided only by a person acting
directly on an authenticated surface, never by a tool a model calls. The MCP surface registers no
`resolve_<entity>_<field>_approval_request` tool, so the catalogue no longer names one. Decide a
request with `client.runtime.approvalRequests.resolve()`, under the deciding person's own token.

### Added — an event rule may react to `topic_gate.hard_refused`

`EventRuleOccurrenceName` gains `topic_gate.hard_refused`: a hard refusal of the topic gate is now a
`system.event`, so a `system.event` rule can name it, filtered by its `category`. Its payload is
`category`, `reason`, `refusal_id`, `input_digest`, `trace_id` and `channel_name`, never the user's text.

### Changed — a refused input's digest is `input_digest`, and it is no plain SHA-256

`TopicRefusalAuditRow`, `BindingViolationAuditRow` and `ReceiptProof` rename `input_sha256` to `input_digest`.
A refusal's is an HMAC under a key derived from its session's, so it means nothing outside that session and dies with an
erasure reaching it, and its `input_masked` reads redacted once that key is gone. A binding row's is `string | null`:
a value refused for a `personal` field leaves no digest, and its `input_masked` is the redaction.

### Changed — a dry-run report carries `diff: PublicationDiff`, and `SpecDiff` is gone

`SpecDryRunReport.spec_diff` (a `SpecDiff`) is now `SpecDryRunReport.diff`, the `PublicationDiff` a
publication of the proposal would make, cut to the sections the poller may read. No route answers a
`SpecDiff` any more, so `SpecDiff`, `SpecChange`, `ImpactSummary`, `ImpactClass`, `ReviewerRole`,
`SpecSection`, `ChangeKind`, `SpecHashes` and `ProposedSpecHashes` are removed. `SpecDryRunSubmitRequest`
gains `semantic_by_locale`, `mode` and `force`, as `SpecDiffRequest` has them: a document that declares
hard refusals can be dry-run only with its sidecars. A proposal the door cannot read is refused
`400 invalid_spec` (it was `invalid_proposed_spec`), and a tenant with no version in force is
`404 tenant_contract_not_found`. `DryRunSubmitRequestSchema` (`@zarel-ai/contract-model`), which no route
parsed, is removed.

### Added — `contract.assistant.getChangeset()` answers `preview_error` beside a `null` diff

`ChangesetPreview.preview_error` (`ChangesetPreviewError`, `{ code, message }`, else `null`) says why a
pending changeset has no `diff`: the refusal an apply would answer (`invalid_spec`,
`stripped_grant_rejected`, ...), or `preview_failed` when the preview itself faulted. A `null` diff
used to be the only answer, and the Dashboard and the CLI showed it as an empty one.

### Changed — `contract.spec.apply()` and `contract.assistant.applyChangeset()` take no `gating`, and answer `PublicationDiff`

`gating` (`reject_breaking_changes`, `max_changes`) is gone from both requests, with `SpecApplyGating` and
`ApplyGating`: it gated on impact classes no diff shows any more. A body that still sends it is refused
with `400 invalid_body` before anything is written, rather than applied as if its threshold had been
honoured. To stop on what a publication changes, read `contract.spec.diff()` first. The `diff` of both
answers, and of `contract.assistant.getChangeset()`, is now the `PublicationDiff` of the versions the
apply compared (`SpecApplyResponse.diff`, `ApplyResult.diff`; `ChangesetPreview.diff` is `null` when the
changeset is not pending or could not be previewed — see `preview_error` below). `ApplyResult` gains the `spec_hash` the route already sent.

### Changed — `contract.spec.diff()` and `contract.drafts.diff()` answer `PublicationDiff`

Both answered a `SpecDiff` (`tenant`, `current`, `proposed`, `changes[]` with an `impact_class`,
`impact_summary`). They now answer the diff an open proposal answers (`contract.publications.diff()`):
`{ base_hash, proposed_hash, changes[] }`, each change `{ section, path, kind, before, after,
human_summary }` over the canonical version model, cut to the sections the caller may read. There is
no impact class or summary any more. `base_hash` is `null` before a tenant's first version.
`spec.diff()` now applies the document as the caller would publish it, so a document the caller could
not publish is answered with that refusal (400, 403, 409 or 422), never a diff. Send what a publish
sends: `SpecDiffRequest` gains `semantic_by_locale`, `mode` and `force`. `spec.diff()` previously
failed on every answer with a malformed-response `ZarelError`: the route sent no envelope.

### Changed — `runtime.llm.credentials.list()` names every declared service, with or without a key

It answered one `LlmCredentialMetadata` per STORED credential. It now answers one
`LlmCredentialListEntry` per live declared LLM service, then one per stored credential whose
declaration is gone: `{ service_name, provider, set_refusal, credential_masked, created_by,
updated_by, created_at, updated_at }`. The credential fields are all `null` for a service with no
key, so counting entries no longer counts keys: filter on `credential_masked !== null`. `provider` is
`null` for a credential no declaration names, and `set_refusal` is the code `put` would be refused
with before its body is read (`PROVIDER_NOT_ALLOWED`, `PROVIDER_NOT_SUPPORTED`,
`UNKNOWN_LLM_SERVICE`), or `null`. `get()` is unchanged.

### Added — `TraceOutcome` and `SpecDryRunOutcome` gain `unknown`

A trace whose external effect was sent and got no definitive answer — an MCP call that timed out, a
webhook whose attempts ran out unanswered — now reads `unknown`. It read `refused`, or `failed`, and
both invite a retry of something that may have been carried out. `runtime.traces.list({ outcome:
'unknown' })` lists them, save one that also recorded a conversation action (`executed`) or waits on a
pending approval (`awaiting_human_decision`). An exhaustive `switch` on either type now has a fifth
case to handle, and a `default` branch must not treat `unknown` as retryable. Nothing records a
reconciliation yet; once something does, one that establishes the effect moves the trace to the
outcome it found.

A conversation's external call the other system answered now reads `executed`, and one that
certainly failed reads `failed`: both read `refused` before.

### Changed — `contract.batch(request)` and `runtime.tools.mcp.list()` are named by their paths

Every other accessor is its path — `POST /runtime/tools/call` is `runtime.tools.call` — and these
two were not: `POST /contract/batch` was `contract.batch.execute(request)` and
`GET /runtime/tools/mcp/list` was `runtime.tools.mcp()`. They are now `contract.batch(request)` and
`runtime.tools.mcp.list()`, with the same arguments and results; the old spellings are gone. The CLI
command is `zarel runtime tools mcp list`, as its README already said.

### Fixed — `runtime.system.health()` reads the body the route answers

The runtime document published `GET /health` as the `{success, data}` envelope; the route answers a
bare `{status, plane, timestamp}`, so the transport refused every health read as a malformed
response. The document now publishes the bare `Health` schema, the operation is no longer
unwrapped, and `HealthResponse` is DERIVED from it — it gains `plane: 'runtime'`.

### Changed — `runtime.events.deliveries.list()` returns what the route answers: `EventDelivery[]`

It was typed `EventListResponse` — `{events: EventRecord[]}`, each record `{id, type, source,
timestamp}` — and the route never sent that. It answers the deliveries as the envelope's `data`,
which the transport unwraps, so a caller reading `.events` read `undefined`. The return type is now
`EventDeliveryListResponse` (`EventDelivery[]`), DERIVED from the published `EventDelivery` schema:
`event_name`, `status`, `attempts`, `created_at` and the rest, with the not-yet-attempted fields
`null`. `EventRecord` and `EventListResponse` are removed. A caller that compiled against them was
reading fields that were never there.

### Added — `runtimeApiKey` and `contractApiKey`: the SDK exchanges an API key itself

`new Zarel({ tenant, runtimeApiKey })` authenticates the runtime plane with a runtime API key
(`zrl_sk_…`), and `contractApiKey` the contract plane with a contract key (`zrl_ck_…`). The SDK
exchanges the key at `POST {plane base URL}/auth/api-key` on the plane's first request, reuses the
token until shortly before its `expires_in`, exchanges ONCE however many requests wait, exchanges
again when it is due, and on a `401` from the plane exchanges once more and retries that request
once. The key is sent to the exchange only — no interceptor, header or error message is handed it.
A refused key throws `ZarelAuthError` (`unauthorized`); an exchange that fails otherwise throws
`ZarelAPIError`. A key and a token for the same plane are exclusive, and so are a key and
`transportManaged`: the constructor throws `ZarelError`.

### Changed — `runtime.mcp` carries its own credential, `mcpToken` (behavioural)

The MCP server is a resource of its own (`{runtime origin}/v1/runtime/mcp`) whose tokens carry their
own audience: it refuses a runtime token, and every other route refuses an MCP token.
`runtime.mcp.call()` now sends `mcpToken` (a string or a provider, like the plane tokens) and never
the runtime token; without one it throws `ZarelAuthError` with the new code `mcp_token_missing`
before any request. `ZarelAuthErrorCode` gains that member, so code that narrows it exhaustively has
a new case.

### Removed — `runtime.system.createApiKey()`, `listApiKeys()` and `deleteApiKey()`

No route served `/api-keys`: every call answered 404. A key is issued for an app outside the SDK, and
a client only exchanges one (above). `ApiKeyCreateRequest`, `ApiKeyCreateResponse`,
`ApiKeyListItem`, `ApiKeyListResponse` and `ApiKeyDeleteResponse` are removed with them.

### Added — `runtimeBaseUrlOf(options)`

The runtime base URL a client built from `{ tenant, runtimeBaseUrl }` calls, exported so a caller
that derives something else from the runtime host (the CLI derives its application's identity
provider) derives it from the same URL.

### Added — a reader with no account: `Zarel.anonymous()` and `runtime.session.anonymous()`

`runtime.session.anonymous()` opens the tenant's anonymous session (`GET /auth/anonymous`) and needs
no credential. `Zarel.anonymous(options)` is a client whose runtime credential is that session: it
opens it on the first request, opens it once however many requests wait on it, renews it before it
expires, and drops one the server refuses with `401` so that the next request opens a new one. It
reads what the tenant grants to `public`. `AnonymousSession` is the session's type.

### Changed — an operation that needs no credential is sent without one (behavioural)

The generated operation map now says, for every operation, whether it needs a credential: an
operation the document declares with `security: []` does not. The transport sends no
`Authorization` header for those and no longer requires a token to call them, so a client built with
no token can open the anonymous session. Every other operation still throws
`ZarelAuthError` before any request when its plane has no token.

### Added — a chain's published heads and the coverage ratio

`runtime.audit.checkpoints(log, { from?, to?, limit?, cursor? })` answers one page of a chain's signed
checkpoints and their anchors, never an event (`read_checkpoints`, which a contract may grant to
`public`). `runtime.audit.coverage({ from, to })` answers, per audited table, the writes recorded
in the window and how many a chain event of the same transaction attests (`read_coverage`).
`AUDIT_LOG_NAMES` lists the five chains, `channels` included, and `AuditLogName` is derived from the
published enum.

### Changed — the authorization surface serves `system` (a type change)

`contract.authorization` reads and writes a role's system grants at the on-path `system`:
`del('public', 'system')` stops publishing evidence to `public`. `AuthorizationStatement` gains the
system family's statements, so code that narrows it exhaustively has a new case.
`AuthorizationQualifiers` was the INTERSECTION of the families' qualifier bags; it is now each
qualifier typed as the union of what the families publish for it. The intersection admitted no
system `when`, because the other families' empty `when` refuses a provider key. Reading a qualifier
is unchanged.

### Changed — `CapabilityCreate` is a union with one branch per kind (a type change)

`contract.capabilities.create()` takes `CapabilityCreate`. It was one object type with `name` and
`type` required and every other key optional, so `{ name, type: 'entity_action' }` compiled, and
the server refused it with 400. It is now a union of seven object types selected by `type`. Each
one requires what the server requires for that kind: `entity_action` requires `action_ref` and
`entity`, and every other kind requires a `config` in its own shape. For example, `llm` requires
`config.prompt_template`.

A literal body the server accepts still compiles. A body the server refuses for a missing key no
longer compiles. So does code that builds the body as the old flat type and fills keys in later,
because the required keys are only known once `type` is. To type one branch, narrow it by `type`:
`Extract<CapabilityCreate, { type: 'llm' }>`.

### Changed — `SchemaCreate.definition` and `SchemaWrite.definition` are typed

Both were `{ [key: string]: unknown }`, and the server refused `{}` with 400. Both are now a
transient schema: `type: 'object'`, a required `properties` map, and optional `description` and
`required`. Each property requires a `type`. An `object` property must declare `properties`, and
an `array` property must declare `items`. The type above does not state those two rules, and the
server still refuses a body that breaks them.

**A definition read with GET no longer type-checks as a write body.** `SchemaRecord.definition`
stays `{ [key: string]: unknown }`, because a stored definition is not validated again when it is read. So
`schemas.put(name, { definition: record.definition })` compiled on 0.6 and fails with TS2322 here.
Check the shape of the value you read before you send it back, or type it yourself.

### Added — `UserToolCatalog.dispatchable_actions`

Every action the actor may DISPATCH by name through `POST /runtime/actions/:name`, exposure
irrelevant. Additive and optional: a consumer that ignores it compiles unchanged.

### Changed — what `UserToolCatalog.actions` CONTAINS (behavioural, not a type change)

`actions[]` is now the **tool surface**: an action appears only when `expose_as_mcp_tool: true`
AND the underlying `(entity, verb)` is granted. It previously carried the first *granted* action
per pair, exposure never read.

**The type is unchanged, so nothing fails to compile — and that is why it is here.** A consumer
rendering action buttons from `catalog.actions` silently loses every action a tenant declared
without `expose_as_mcp_tool: true`, and the bare `/runtime/records` surface answers
`action_required` for a verb carrying a named action — so the verb ends up with no path at all.

**Migration: read `dispatchable_actions` for anything a user may INVOKE**; read `actions` only
when you mean the MCP tool surface (the actions the server exposes as MCP tools). Guard for a server
that predates the field:

```ts
const invocable = catalog.dispatchable_actions ?? catalog.actions ?? [];
```

When an `(entity, verb)` pair carried more than one action, the catalogue could name one that is
not exposed as a tool while omitting the one that is. The two fields answer one question each now.

### Changed — `contract.skills.put()` and `.patch()` take the published bodies

Both answered `501 ENDPOINT_PLANNED` for every body on earlier servers, so their `Record<string, unknown>`
parameter described nothing. They are typed from the document now. `put(name, input)` takes the
whole declaration, the same shape `create` takes, and `patch(name, patch)` takes the members to
change. A call that compiled against the open type and sends a key the server refuses no longer
compiles.

**`put` replaces.** A list the body omits is stored empty and an omitted `mcp_tool` is removed.
To change one member and keep the rest, use `patch`.

### Fixed — `runtime.audit.evidence()` and `runtime.traces.bundle()` download on the client the SDK builds

Both threw *"FetchClient does not support binary downloads — wire `fetchRaw(path)` on your custom
client"* on every call, because the SDK's own client could not read a body that is not JSON and
no client it builds has a `fetchRaw`. They now return the `application/gzip` body as an
`ArrayBuffer`, byte for byte, with the same headers, retries and errors as any other read: a
refusal is a `ZarelAPIError` carrying `status` (a 413 for a range over the per-bundle cap) and a
401 is a `ZarelAuthError`. A custom client's `fetchRaw` is no longer consulted: a client handed
to `AuditResource` or `TracesResource` from `@zarel-ai/sdk/resources` directly now needs a
`getBinary(path, query, { operationId })` answering the body's bytes.

### Fixed — `runtime.imports.snapshot()` and `runtime.records.bulk()` return their result

Both answered `undefined`. The routes sent the result flat while the document published the success
envelope, so the transport unwrapped a `data` that was not there; a `success: false` result was
thrown as `HTTP 200: request failed`, with its `errors` lost. The routes now answer the envelope,
and both methods return the result: a refused role assignment is in `errors`, and so is a refused
record under `collect-errors` — under `fail-fast` a refused record is the route's 400, thrown as a
`ZarelAPIError`.

### Changed — `SnapshotImportResponse`, `BulkImportResponse` and `BulkImportItemResult` are derived from the document

They were hand-written. They are now the published `SnapshotImportResult`, `BulkImportResult` and
`BulkImportItemResult`. Two differences a compiler sees: `SnapshotImportResponse` gains
`records_unchanged` — the rows a `restore` found already present and equal, and did not write — and
`BulkImportItemResult.record` is an object rather than `unknown`.

### Changed — what a `restore` snapshot import does with a row already present (behavioural)

A `restore` is idempotent: a row already present and equal on every field it states is counted in
`records_unchanged` and not written; one that differs is refused, naming the fields. A row is found
by its `id` and by its entity's unique fields, so a row with neither is refused rather than created —
it could only be duplicated by the next run. An `id` is a positive integer. `clean` is unchanged.

## 0.6.0

Published to npm; no entry was written for it, and one is not reconstructed here. Working out
what a release contained by reading its diff afterwards is a guess about intent, and this file is
meant to be quotable. Recorded as a gap so the next reader does not take the jump from 0.7.0 to
0.5.0 for a missing publish.

## 0.5.0

### Removed — `IntentType` (breaking)

The exported `IntentType` union is **gone**, and `ConversationResponse.intent_type` is now typed
`string`. A consumer importing it gets `TS2305: Module '@zarel-ai/sdk' has no exported member
'IntentType'`; the migration is to use `string`.

**It was deleted rather than corrected, because no finite list can be correct.** Two of the platform's
canonical intent families are declared as regexes, parametric over the entity and action names each
tenant writes in its own contract — `{entity_name}.{create|read|update|delete|list}` and
`action.<name>`. Any enumeration therefore omits values the platform emits the moment a tenant
declares a new entity.

Checked against the intent types the server emits, the 11-member union was wrong in both
directions: **7 members were never emitted** (`entity.read`, three
`conversation.*`, three `workflow.*`) and it **omitted 31 that did**, including both intent types
that are actually live. An exhaustive `switch` over it had dead branches for values that can never
arrive and failed to compile for values that arrive on every turn.

The package's OpenAPI-generated types already declared `intent_type: string`; the hand-written union
was a second, narrower, false list beside them.

The rule that replaces it: an intent type is a string, and no published type enumerates it.

### Also removed

`workflow.approve`, `workflow.reject` and `workflow.start` — declared in the union above and emitted
by nothing. `workflow.trigger` and `workflow.execute` remain, because running code emits them.
