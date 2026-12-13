// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// Types for the `contract.treatment` family — the baseline treatment document, its
// `rails`, and the normalized child collection `profiles`.
//
// EVERY SHAPE HERE IS DERIVED from the contract API's OpenAPI document (through
// `generated/contract.ts`), so there is one description of the `/contract/treatment*` and
// `/contract/metadata` wire. The treatment document is closed: the route refuses keys it
// does not declare.
//
// `ContractTreatmentWrite` refuses `profiles` and `rails`, and the refusal names the route to use.
// The collection DELETE answers `{success, data: {message}}`.

import type {
    ContractTreatmentPatchPayload,
    ContractTreatmentRailsPatchPayload,
    ContractDeletedAckPayload,
    ContractProfileCreatePayload,
    ContractProfileWritePayload,
    ContractProfilePayload,
    ContractTenantMetadataPayload,
    ContractTenantMetadataWritePayload,
    ContractTenantMetadataPatchPayload,
    ContractTreatmentPayload,
    ContractTreatmentRailsPayload,
    ContractTreatmentWritePayload,
} from '../generated';

/**
 * The baseline conversation treatment as the READ answers it: the fields a write body may name.
 */
export type ContractTreatment = ContractTreatmentPayload;

/**
 * The PATCH bodies. Deliberately NOT the write types: RFC 7396 reads `null` as a REMOVAL,
 * and it is the only way to clear a field. Typing both verbs with the write body made
 * `patch({persona: null})` a compile error on a route that answers 200 with the key gone.
 *
 * A NESTED removal (`{style: {tone: null}}`) is expressible too: every nested value
 * names a `*Patch` sibling whose properties admit `null`, so clearing one key inside `style` and
 * leaving its siblings standing compiles and answers 200.
 *
 * TWO PLACES IT DOES NOT, and both are the schema telling the truth rather than a gap.
 * `hard_refusals` requires both its keys on the MERGED value, so clearing either would leave a
 * document the server refuses in every stored state — clear `hard_refusals` whole instead. And
 * `drift_detection.max_turns_without_domain_action` carries a server-side default, so a `null` there is
 * accepted and RE-DEFAULTED rather than removed; only `{drift_detection: null}` clears it.
 */
export type ContractTreatmentPatch = ContractTreatmentPatchPayload;
export type ContractTreatmentRailsPatch = ContractTreatmentRailsPatchPayload;

/**
 * The PUT/PATCH body: `profiles` and `rails` are refused here, each by name, each pointing at
 * the route that owns it.
 */
export type ContractTreatmentWrite = ContractTreatmentWritePayload;

/** The non-overridable half of the treatment, applied AFTER any profile merge. */
export type ContractTreatmentRails = ContractTreatmentRailsPayload;

/** One treatment profile — a named partial override, stored as one blob. */
export type ContractProfile = ContractProfilePayload;

/** The PUT/PATCH body for a profile — the flat treatment. */
export type ContractProfileWrite = ContractProfileWritePayload;

/**
 * The POST body — `ContractProfileWrite` plus `name`.
 *
 * NO `channels`: a profile's channel membership is not written by any route of the contract
 * API.
 */
export type ContractProfileCreate = ContractProfileCreatePayload;

/**
 * The tenant metadata composite. `label` is RESOLVED from the contract's semantic labels
 * against the request locale — it is not writable here.
 */
export type ContractTenantMetadata = ContractTenantMetadataPayload;

/** The PUT body for the metadata composite. `label` is refused. */
export type ContractTenantMetadataWrite = ContractTenantMetadataWritePayload;

/**
 * The PATCH body for the metadata composite (RFC 7396): `domain: null` clears the domain. The server
 * refuses one naming neither `domain` nor `spec_version`; this type, generated from an `anyOf`, does not.
 */
export type ContractTenantMetadataPatch = ContractTenantMetadataPatchPayload;

/** What the collection DELETE answers. Not `void`. */
export type ContractDeletedAck = ContractDeletedAckPayload;
