// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { describe, it, expect, jest } from '@jest/globals';
import type { FetchClient } from '../src/_internal/fetch-client';
import { LabelsResource, LocalesResource } from '../src/contract/roots/labels';
import { ApprovalRequestsResource } from '../src/resources/approval-requests';
import { PublicationsResource } from '../src/contract/publications';

describe('LabelsResource (the table, a locale file) and LocalesResource', () => {
    it('reads the whole table in one GET', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ elements: [] }));
        await new LabelsResource({ get } as unknown as FetchClient).table();
        expect(get).toHaveBeenCalledWith('/contract/labels', undefined, { operationId: 'listLabels' });
    });

    it('reads the locales the environment offers', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ canonical_locale: 'en', locales: ['en', 'es'] }));
        await new LocalesResource({ get } as unknown as FetchClient).list();
        expect(get).toHaveBeenCalledWith('/contract/locales', undefined, { operationId: 'listLocales' });
    });

    it('stages a locale file with one PUT of its locale', async () => {
        const put = jest.fn(async (..._args: unknown[]) => ({ locale: 'es', written: 1, deleted: 0 }));
        const file = { elements: [{ element_type: 'field', element_name: 'status', label: 'Estado' }] };
        await new LabelsResource({ put } as unknown as FetchClient).putLocale('es', file);
        expect(put).toHaveBeenCalledWith('/contract/labels/es', file, { operationId: 'putLocaleFile' });
    });
});

describe('the pending-decision counts', () => {
    it('counts the requests the caller may resolve in one GET', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ count: 2 }));
        expect(await new ApprovalRequestsResource({ get } as unknown as FetchClient).countPendingApprovalRequests()).toEqual({ count: 2 });
        expect(get).toHaveBeenCalledWith('/runtime/approval-requests/pending-count', undefined, { operationId: 'countPendingApprovalRequests' });
    });

    it('counts the publications awaiting the caller in one GET', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ count: 1 }));
        expect(await new PublicationsResource({ get } as unknown as FetchClient).countPending()).toEqual({ count: 1 });
        expect(get).toHaveBeenCalledWith('/contract/publications/pending-count', undefined, { operationId: 'countPendingPublications' });
    });
});
