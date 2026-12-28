// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The SDK's authorization operationIds must exist in the GENERATED unwrap map.
 *
 * The operationId is the single unwrap authority, and the
 * transport fails fast on an unmapped one — so a wrong id is not a cosmetic slip,
 * it breaks the call at runtime. The SDK carries zero runtime dependencies, so
 * it cannot import the canonical suffix derivation from `@zarel-ai/contract-model`; it
 * mirrors it locally. This suite is what stops that mirror drifting: it derives
 * every id the resource can emit and asserts the generated map contains it.
 */

import { CONTRACT_OPERATIONS } from '../src/generated/unwrap-map';
import { authorizationOperationSuffix, authorizationPublishedPath } from '../src/resources/authorization-operation-ids';
import { CONTRACT_SECTION_NAMES } from '../src/types/tools';

/**
 * The contract's sections, from the SDK's own mirror of the canonical list. A list written here held 15 of the
 * 23: `schedules`, `identity`, `labels` and the section of the API keys were derived for no test.
 */
const CONFIG_SECTIONS = CONTRACT_SECTION_NAMES;

const OPERATIONAL_SAMPLES = [
    'records/orders',
    'flows/instances/intake',
    'llm/services/primary',
    'mcp/stripe/create_charge',
] as const;

/**
 * The runtime resources, each a verb's on-path of its own (`RUNTIME_RESOURCES` in `@zarel-ai/contract-model`),
 * mirrored for the same zero-dependency reason. contract-api's vocabulary gate holds the document to that
 * declaration in both directions; this holds the SDK's derivation to the document for each of them.
 */
const RUNTIME_RESOURCES = [
    'audit/traces', 'audit/refusals', 'audit/checkpoints', 'audit/coverage',
    'flows/instances', 'schedules/firings', 'roles/assignments',
    'credentials/llm_service', 'credentials/embedding_service', 'credentials/mcp_server',
    'credentials/payment_service', 'credentials/identity_upstream', 'credentials/channel',
    'identity/codes', 'events/subscriptions', 'channels/bindings', 'channels/directives',
    'payments/issues', 'payments/transactions', 'records', 'system',
] as const;

const contractOps: Record<string, unknown> = CONTRACT_OPERATIONS;

describe('authorization operationIds resolve against the generated unwrap map', () => {
    it('the collection operations are mapped', () => {
        expect(Object.keys(contractOps)).toContain('listRoleGrants');
        expect(Object.keys(contractOps)).toContain('createRoleGrant');
    });

    it.each([...CONFIG_SECTIONS, ...OPERATIONAL_SAMPLES, ...RUNTIME_RESOURCES])('every verb on %s is mapped', (onPath) => {
        const suffix = authorizationOperationSuffix(onPath);
        for (const verb of ['get', 'put', 'patch', 'delete']) {
            const operationId = `${verb}Grant${suffix}`;
            expect({ onPath, operationId, mapped: Object.prototype.hasOwnProperty.call(contractOps, operationId) })
                .toEqual({ onPath, operationId, mapped: true });
        }
    });

    it('dynamic families are SINGULAR so they cannot collide with a config section', () => {
        // `flows` (the section) and `flows/instances/{name}` (one flow) both pascal-case to
        // "Flows"; that collision produced duplicate operationIds and a TS2300
        // in the generated types. Singular ids are the fix, pinned here.
        expect(authorizationOperationSuffix('flows')).toBe('OnFlows');
        expect(authorizationOperationSuffix('flows/instances/intake')).toBe('OnFlow');
        expect(authorizationOperationSuffix('records/orders')).toBe('OnRecord');
        expect(authorizationOperationSuffix('llm/services/primary')).toBe('OnLlmService');
    });

    it('a runtime collection is not the family whose items it holds', () => {
        expect(authorizationOperationSuffix('records')).toBe('OnRecords');
        expect(authorizationOperationSuffix('flows/instances')).toBe('OnFlowsInstances');
        expect(authorizationOperationSuffix('credentials/llm_service')).toBe('OnCredentialsLlmService');
        expect(authorizationOperationSuffix('system')).toBe('OnSystem');
    });

    it('no two on-paths derive one operationId', () => {
        const suffixes = [...new Set<string>([...CONFIG_SECTIONS, ...OPERATIONAL_SAMPLES, ...RUNTIME_RESOURCES])].map(authorizationOperationSuffix);
        expect(suffixes.filter((suffix, index) => suffixes.indexOf(suffix) !== index)).toEqual([]);
    });

    it('a section or a runtime resource is spelled kebab-case in its URL, and a declared name travels as written', () => {
        expect(authorizationPublishedPath('mcp_servers')).toBe('mcp-servers');
        expect(authorizationPublishedPath('credentials/llm_service')).toBe('credentials/llm-service');
        expect(authorizationPublishedPath('audit/traces')).toBe('audit/traces');
        expect(authorizationPublishedPath('records/order_items')).toBe('records/order_items');
        expect(authorizationPublishedPath('flows/instances/new_hire')).toBe('flows/instances/new_hire');
        expect(authorizationPublishedPath('llm/services/my_model')).toBe('llm/services/my_model');
        expect(authorizationPublishedPath('mcp/my_server/create_charge')).toBe('mcp/my_server/create_charge');
        expect(authorizationPublishedPath('channels/whatsapp_support')).toBe('channels/whatsapp_support');
        expect(authorizationPublishedPath('channels/keys')).toBe('channels/keys');
        expect(authorizationPublishedPath('identity/keys')).toBe('identity/keys');
    });

    it('nested config sections keep every segment', () => {
        expect(authorizationOperationSuffix('channels')).toBe('OnChannels');
        expect(authorizationOperationSuffix('channels/keys')).toBe('OnChannelsKeys');
        expect(authorizationOperationSuffix('identity')).toBe('OnIdentity');
        expect(authorizationOperationSuffix('identity/keys')).toBe('OnIdentityKeys');
    });
});
