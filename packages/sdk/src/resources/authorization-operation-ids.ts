// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The operationId suffix for an on-path — mirrors the OpenAPI generator exactly.
 *
 * The operationId is the SINGLE unwrap authority, so every call
 * must name its operation. The SDK carries zero runtime dependencies, so it
 * cannot import the canonical derivation from `@zarel-ai/contract-model`; it mirrors
 * it here instead, and `authorization-operation-ids.test.ts` asserts every
 * derived id exists in the GENERATED unwrap map, so the mirror cannot drift
 * silently.
 *
 * Dynamic families are SINGULAR (`OnFlow`, not `OnFlows`) because the config
 * section `flows` and the per-flow grant `flows/instances/{name}` would otherwise collide.
 */
export function authorizationOperationSuffix(onPath: string): string {
    if (onPath.startsWith('records/')) return 'OnRecord';
    if (onPath.startsWith('flows/instances/')) return 'OnFlow';
    if (onPath.startsWith('llm/services/')) return 'OnLlmService';
    if (onPath.startsWith('mcp/')) return 'OnMcpTool';
    // A contract section or a runtime resource (`audit/traces`, `records`, `flows/instances`, `system`): every segment, as it is.
    const pascal = onPath
        .split(/[^a-zA-Z0-9]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join('');
    return `On${pascal}`;
}

/**
 * The families whose on-path ends in a name the contract declares: an entity, a flow, an LLM service, a tool, a
 * channel. The three fixed paths under `channels/` (`keys`, `directives`, `bindings`) hold no underscore, so they
 * read the same either way.
 */
const NAMED_FAMILY_PREFIXES = ['records/', 'flows/instances/', 'llm/services/', 'mcp/', 'channels/'] as const;

/**
 * The on-path as its item URL spells it. A contract section or a runtime resource is an identifier,
 * written snake_case in a contract and kebab-case in a URL (`mcp_servers` at `mcp-servers`,
 * `credentials/llm_service` at `credentials/llm-service`). The name a family's on-path ends in is
 * the contract's own value, and travels as it is written.
 */
export function authorizationPublishedPath(onPath: string): string {
    if (NAMED_FAMILY_PREFIXES.some((prefix) => onPath.startsWith(prefix))) return onPath;
    return onPath.replace(/_/g, '-');
}
