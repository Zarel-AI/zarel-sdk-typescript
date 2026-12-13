// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { type FetchClient, localeQueryOrUndefined } from '../_internal/fetch-client';
import type { PublicationPreviewPayload } from '../generated';
import type {
    SpecPublishRequest,
    SpecSemanticsPublishRequest,
    SpecPublishResponse,
    SpecPublishProposedResponse,
    SpecPublishReplay,
    SpecPublishProposedReplay,
    SpecDiffRequest,
    SpecApplyRequest,
    SpecApplyResponse,
    SpecApplyUnchangedResponse,
    SpecApplyProposedResponse,
    SpecApplyReplay,
    SpecApplyProposedReplay,
    SpecSnapshotV1Response,
    SpecDryRunSubmitRequest,
    SpecDryRunSubmitResponse,
    SpecDryRunJob,
} from '../types/spec';
import type { LocaleOptions } from '../types/locale';

/**
 * A promotion: the contract of a tenant that granted this one a copy, published on THIS one under the caller's own token. The
 * platform signs what it read and hands the signature over with the files (`attestation`); `diff` and `apply` carry it back
 * as `X-Promotion-Attestation`, so the target can record the source only for exactly these files. A request that carries
 * none is no promotion.
 */
export interface PromotionOptions {
    readonly promotionAttestation?: string;
}

function promotionHeaders(options: PromotionOptions | undefined): { readonly headers?: Record<string, string> } {
    return options?.promotionAttestation === undefined ? {} : { headers: { 'X-Promotion-Attestation': options.promotionAttestation } };
}

/**
 * Spec resource: publish, diff, apply, snapshot and dry-run a tenant's contract.
 *
 * Operations (paths are relative to the contract API base URL):
 *   - publish(req)    → POST /contract/spec/publish
 *   - diff(req)       → POST /contract/spec/diff
 *   - apply(req)      → POST /contract/spec/apply
 *   - snapshot()      → GET  /contract/spec/snapshot
 *   - dryRun(req)     → POST /contract/spec/dry-run
 *   - dryRunReport()  → GET  /contract/spec/dry-run/:id
 *   - dryRunCancel()  → DELETE /contract/spec/dry-run/:id
 */
/** What `copySource` answers: the files to diff and apply on this tenant, and the attestation to publish them with. */
export interface CopySource {
    readonly tenant_name: string;
    readonly source: string;
    readonly version: number;
    readonly contract: { readonly structural: string; readonly semantic_by_locale: Readonly<Record<string, string>> };
    readonly attestation: string;
    readonly attestation_expires_at: string;
}

export class SpecResource {
    public constructor(private readonly client: FetchClient) {}

    /**
     * A document that changes a section the version in force names approvers for answers `publication`,
     * and is not live. A retry under the request's key answers a replay, `deduplicated: true`.
     */
    public async publish(request: SpecPublishRequest): Promise<SpecPublishResponse | SpecPublishProposedResponse | SpecPublishReplay | SpecPublishProposedReplay> {
        return await this.client.post<SpecPublishResponse | SpecPublishProposedResponse | SpecPublishReplay | SpecPublishProposedReplay>('/contract/spec/publish', request, { operationId: 'specPublish' });
    }

    /**
     * POST /contract/spec/publish with no `files.structural`: the semantic plane alone, over the version in force and
     * the base `expected_base` names. A person holding `labels: update` for the locales it changes, and no structural
     * grant, may send it.
     */
    public async publishSemantics(request: SpecSemanticsPublishRequest): Promise<SpecPublishResponse | SpecPublishProposedResponse | SpecPublishReplay | SpecPublishProposedReplay> {
        return await this.client.post<SpecPublishResponse | SpecPublishProposedResponse | SpecPublishReplay | SpecPublishProposedReplay>('/contract/spec/publish', request, { operationId: 'specPublish' });
    }

    /**
     * What publishing the document would change: the version diff a proposal of it would answer, and
     * the `base` it was read over, which `apply` or `publish` of the same document sends back as
     * `expected_base`.
     */
    public async diff(request: SpecDiffRequest, options?: PromotionOptions): Promise<PublicationPreviewPayload> {
        return await this.client.post<PublicationPreviewPayload>('/contract/spec/diff', request, { operationId: 'specDiff', ...promotionHeaders(options) });
    }

    /**
     * `applied: false` with a `publication`: the apply waits for its approvers, and nothing of it is live.
     * `applied: false` with none: it would change nothing, and nothing was written.
     * A retry under the request's key answers a replay, `deduplicated: true`.
     */
    public async apply(request: SpecApplyRequest, options?: PromotionOptions): Promise<SpecApplyResponse | SpecApplyUnchangedResponse | SpecApplyProposedResponse | SpecApplyReplay | SpecApplyProposedReplay> {
        return await this.client.post<SpecApplyResponse | SpecApplyUnchangedResponse | SpecApplyProposedResponse | SpecApplyReplay | SpecApplyProposedReplay>('/contract/spec/apply', request, { operationId: 'specApply', ...promotionHeaders(options) });
    }

    public async snapshot(options?: LocaleOptions): Promise<SpecSnapshotV1Response> {
        const q = localeQueryOrUndefined(options);
        // GET /contract/spec/snapshot returns the flat TenantContract body
        // directly, with no {success,data} envelope. The response IS the
        // snapshot — opt out of the transport envelope-unwrap so the bare
        // body is returned unchanged (unwrapping would erase entities/roles).
        const data = await this.client.get<Record<string, unknown>>(
            '/contract/spec/snapshot',
            q,
            { operationId: 'specSnapshot' },
        );
        const contractVersion = Number(data.contract_version ?? 0);
        // The version is the server's `spec_hash`; nothing here derives one.
        const hash = data.spec_hash;
        if (typeof hash !== 'string') {
            throw new Error('GET /contract/spec/snapshot returned no spec_hash: the server reports no version.');
        }
        // The base a publication of an edit of this snapshot names; nothing here derives one either.
        const base = data.base;
        if (typeof base !== 'string') {
            throw new Error('GET /contract/spec/snapshot returned no base: the server reports nothing a publication could name.');
        }
        return {
            tenant_name: String((data.metadata as { name?: string } | undefined)?.name ?? ''),
            spec_version: String((data.spec_version as string | undefined) ?? hash),
            contract_version: contractVersion,
            hash,
            base,
            contract: data,
        };
    }

    /**
     * GET /contract/spec/export — the published contract as the files an import takes: the structural document and one
     * semantic sidecar per locale, with the version they were read at. `version` pins the read to the version in
     * force; any other is refused (409), since a past version keeps no document. The platform's source principal is the
     * only caller admitted on another tenant's contract.
     */
    public async export(options: { readonly version?: number } = {}): Promise<{ readonly version: number; readonly structural: string; readonly semantic: Readonly<Record<string, string>> }> {
        return await this.client.get<{ version: number; structural: string; semantic: Record<string, string> }>(
            '/contract/spec/export',
            options.version === undefined ? undefined : { version: String(options.version) },
            { operationId: 'specExport' },
        );
    }

    /**
     * GET /contract/spec/copy-sources — the tenants that granted this one a copy of their contract, by name:
     * each source's own explicit grant, as platform-api reads them. Asked by whoever holds `promote_contract`.
     */
    public async copySources(): Promise<{ readonly sources: readonly string[] }> {
        return await this.client.get<{ sources: string[] }>('/contract/spec/copy-sources', undefined, { operationId: 'specCopySources' });
    }

    /**
     * POST /contract/spec/copy-source — the contract files of a tenant that granted this one a copy, re-addressed to THIS tenant,
     * with the attestation to carry as `promotionAttestation` into the diff and apply of the publication that follows.
     */
    public async copySource(input: { readonly source: string; readonly version?: number }): Promise<CopySource> {
        return await this.client.post<CopySource>('/contract/spec/copy-source', input, { operationId: 'specCopySource' });
    }

    /** GET /contract/spec/snapshot/locale-coverage — i18n coverage report for the published snapshot. */
    public async snapshotLocaleCoverage(options?: LocaleOptions): Promise<Record<string, unknown>> {
        return await this.client.get<Record<string, unknown>>(
            '/contract/spec/snapshot/locale-coverage',
            localeQueryOrUndefined(options),
            { operationId: 'specSnapshotLocaleCoverage' },
        );
    }

    /**
     * GET /contract/spec/snapshot/semantic-diff — semantic diff between two published
     * contract versions. `from`/`to` are REQUIRED (contract versions, ≥ 1).
     */
    public async snapshotSemanticDiff(input: { from: number; to: number } & LocaleOptions): Promise<Record<string, unknown>> {
        const query: Record<string, string> = { from: String(input.from), to: String(input.to) };
        if (input.locale) query.locale = input.locale;
        return await this.client.get<Record<string, unknown>>(
            '/contract/spec/snapshot/semantic-diff',
            query,
            { operationId: 'specSnapshotSemanticDiff' },
        );
    }

    /**
     * Submit an async dry-run.
     */
    public async dryRun(request: SpecDryRunSubmitRequest): Promise<SpecDryRunSubmitResponse> {
        return await this.client.post<SpecDryRunSubmitResponse>('/contract/spec/dry-run', request, { operationId: 'specDryRunSubmit' });
    }

    /**
     * Poll the dry-run job for status / report.
     */
    public async dryRunReport(reportId: string, options?: LocaleOptions): Promise<SpecDryRunJob> {
        const path = `/contract/spec/dry-run/${encodeURIComponent(reportId)}`;
        const q = localeQueryOrUndefined(options);
        return q
            ? await this.client.get<SpecDryRunJob>(path, q, { operationId: 'specDryRunGet' })
            : await this.client.get<SpecDryRunJob>(path, undefined, { operationId: 'specDryRunGet' });
    }

    /**
     * Cancel a queued / running dry-run job.
     */
    public async dryRunCancel(reportId: string): Promise<void> {
        await this.client.del<void>(`/contract/spec/dry-run/${encodeURIComponent(reportId)}`, { operationId: 'specDryRunCancel' });
    }
}
