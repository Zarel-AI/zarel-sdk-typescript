// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { ZarelError } from '../errors';
import { type FetchClient, localeQuery } from '../_internal/fetch-client';
import type {
    ToolCatalogResponse,
    McpToolsResponse,
    ToolCallRequest,
    ToolCallResponse,
} from '../types/tools';
import type { LocaleOptions } from '../types/locale';

/** `runtime.tools.mcp`: the raw MCP tool definitions, under `/runtime/tools/mcp`. */
export class McpToolsResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Get raw MCP tool definitions filtered by user permissions.
     * Pass `{locale}` to receive descriptions in that locale.
     */
    async list(options?: LocaleOptions): Promise<McpToolsResponse> {
        return await this.client.get<McpToolsResponse>('/runtime/tools/mcp/list', localeQuery(options), { operationId: 'runtimeToolsMcpList' });
    }
}

export class ToolsResource {
    /** `GET /runtime/tools/mcp/list` is `mcp.list()`: the accessor is the path. */
    readonly mcp: McpToolsResource;

    constructor(private readonly client: FetchClient) {
        this.mcp = new McpToolsResource(client);
    }

    /**
     * Get the permission-filtered tool catalog for the authenticated user.
     * Pass `{locale}` to receive labels in that locale.
     */
    async list(options?: LocaleOptions): Promise<ToolCatalogResponse> {
        return await this.client.get<ToolCatalogResponse>('/runtime/tools', localeQuery(options), { operationId: 'runtimeToolsList' });
    }

    /**
     * Invoke an MCP tool directly by name.
     *
     * The call is sent ONCE unless you pass an `idempotencyKey`: a tool that writes through the write
     * boundary (`assign_role`, `set_role_expiry`, `revoke_role`, `recompute_entity`) holds the key and
     * answers a repeat with the first answer, so it may be sent again after a lost answer; every other
     * tool ignores the key, and sending it again could run it twice. The key is 64 lowercase hex
     * characters you mint and keep for every attempt of the one call.
     */
    async call(tool: string, parameters: Record<string, unknown>, options?: { readonly idempotencyKey?: string }): Promise<ToolCallResponse> {
        const request: ToolCallRequest = { tool, parameters };
        if (options?.idempotencyKey !== undefined && !/^[0-9a-f]{64}$/.test(options.idempotencyKey)) {
            throw new ZarelError('idempotencyKey must be 64 lowercase hex characters');
        }
        return await this.client.post<ToolCallResponse>('/runtime/tools/call', request, {
            operationId: 'runtimeToolsCall',
            skipIdempotency: options?.idempotencyKey === undefined,
            ...(options?.idempotencyKey === undefined ? {} : { headers: { 'Idempotency-Key': options.idempotencyKey } }),
        });
    }
}
