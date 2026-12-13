// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { FetchClient } from '../_internal/fetch-client';
import type { ApprovalNoticeList, ApprovalNoticeSeen } from '../types/approval-notices';

/**
 * The word owed to the person who raised an approval request once it ended, `/runtime/approval-notices`:
 * the caller's own unseen notices, and marking one seen. A notice carries no text; the decision, its
 * note and the record are read through `approvalRequests.get`.
 */
export class ApprovalNoticesResource {
    constructor(private readonly client: FetchClient) {}

    async listApprovalNotices(): Promise<ApprovalNoticeList> {
        return await this.client.get<ApprovalNoticeList>('/runtime/approval-notices', undefined, { operationId: 'listApprovalNotices' });
    }

    /** The caller has seen the notice of request `approvalRequestId`. Sent again it changes nothing. */
    async markApprovalNoticeSeen(approvalRequestId: string): Promise<ApprovalNoticeSeen> {
        return await this.client.patch<ApprovalNoticeSeen>(
            `/runtime/approval-notices/${encodeURIComponent(approvalRequestId)}`,
            { seen: true },
            { operationId: 'markApprovalNoticeSeen' },
        );
    }
}
