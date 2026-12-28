// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { type FetchClient, localeQuery } from '../_internal/fetch-client';
import type {
    ApprovalRequestCreateBody,
    ApprovalRequestListParams,
    ApprovalRequestListResponse,
    ApprovalRequestResolveInput,
    ApprovalRequestPatchResponse,
    ApprovalRequestResponse,
} from '../types/approval-requests';
import type { LocaleOptions } from '../types/locale';

/**
 * The one store of pending approvals, `/runtime/approval-requests` (mutable). A request holds a
 * state transition or a write a run could not take without a human (`kind`).
 */
export class ApprovalRequestsResource {
    constructor(private readonly client: FetchClient) {}

    async listApprovalRequests(
        params?: ApprovalRequestListParams,
        options?: LocaleOptions,
    ): Promise<ApprovalRequestListResponse> {
        const query: Record<string, string | string[] | undefined> = {};
        if (params?.status) query.status = params.status;
        if (params?.roles && params.roles.length > 0) query.roles = params.roles;
        if (options?.locale) query.locale = options.locale;
        return await this.client.get<ApprovalRequestListResponse>('/runtime/approval-requests', query, { operationId: 'listApprovalRequests' });
    }

    /**
     * How many pending requests the caller may resolve: one count, none of the rows. The count a
     * bell reads; the list is for the queue itself.
     */
    async countPendingApprovalRequests(): Promise<{ readonly count: number }> {
        return await this.client.get<{ count: number }>('/runtime/approval-requests/pending-count', undefined, { operationId: 'countPendingApprovalRequests' });
    }

    /**
     * Convenience: list approval requests with `status=pending`.
     */
    async listPendingApprovalRequests(
        params?: { roles?: string[] },
        options?: LocaleOptions,
    ): Promise<ApprovalRequestListResponse> {
        return await this.listApprovalRequests({
            status: 'pending',
            ...(params?.roles && params.roles.length > 0 ? { roles: params.roles } : {}),
        }, options);
    }

    async getApprovalRequest(approvalRequestId: string, options?: LocaleOptions): Promise<ApprovalRequestResponse> {
        return await this.client.get<ApprovalRequestResponse>(
            `/runtime/approval-requests/${encodeURIComponent(approvalRequestId)}`,
            localeQuery(options),
            { operationId: 'getApprovalRequest' },
        );
    }

    async createApprovalRequest(body: ApprovalRequestCreateBody): Promise<ApprovalRequestResponse> {
        return await this.client.post<ApprovalRequestResponse>('/runtime/approval-requests', body, { operationId: 'createApprovalRequest' });
    }

    /**
     * Resolve (approve/reject) a pending approval request.
     */
    async resolveApprovalRequest(
        approvalRequestId: string,
        body: ApprovalRequestResolveInput,
    ): Promise<ApprovalRequestPatchResponse> {
        return await this.client.patch<ApprovalRequestPatchResponse>(
            `/runtime/approval-requests/${encodeURIComponent(approvalRequestId)}`,
            body,
            { operationId: 'resolveApprovalRequest' },
        );
    }
}
