// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.labels — one label row of one element in one locale.
// GET/PUT on /contract/labels/{locale}/{element_type}/{element_name}[/{sub_name}]: the semantic plane's
// granular write, an edit of the caller's draft like any other, charged by what it changes.

import type { FetchClient } from '../../_internal/fetch-client';
import type {
    ContractLabelPayload, ContractLabelTablePayload, ContractLabelWritePayload,
    ContractLocaleFilePayload, ContractLocaleFileResultPayload, ContractLocalesPayload,
} from '../../generated';

/** The key of one label row; `subName` is for the rows an element's parts carry (a field's enum value, a check). */
export interface LabelKey {
    readonly locale: string;
    readonly elementType: string;
    readonly elementName: string;
    readonly subName?: string;
}

const pathOf = (key: LabelKey): string => {
    const parts = [key.locale, key.elementType, key.elementName, ...(key.subName === undefined || key.subName === '' ? [] : [key.subName])];
    return `/contract/labels/${parts.map(encodeURIComponent).join('/')}`;
};

export class LabelsResource {
    constructor(private readonly client: FetchClient) {}

    /**
     * Every element that carries words, with its text in every locale the environment offers, in one read. The
     * elements are those the canonical language states: the same definition the coverage report reads.
     */
    async table(): Promise<ContractLabelTablePayload> {
        return await this.client.get('/contract/labels', undefined, { operationId: 'listLabels' });
    }

    /**
     * Stages a locale file into the draft in one write. The file is the whole truth of its locale: an element it
     * does not state is deleted, and an element that carries no words is refused with nothing written.
     */
    async putLocale(locale: string, file: ContractLocaleFilePayload): Promise<ContractLocaleFileResultPayload> {
        return await this.client.put(`/contract/labels/${encodeURIComponent(locale)}`, file, { operationId: 'putLocaleFile' });
    }

    async get(key: LabelKey): Promise<ContractLabelPayload> {
        const operationId = key.subName === undefined || key.subName === '' ? 'getLabel' : 'getLabelOfSubElement';
        return await this.client.get(pathOf(key), undefined, { operationId });
    }

    /** Sets the whole row: a member left out is cleared. */
    async set(key: LabelKey, input: ContractLabelWritePayload): Promise<ContractLabelPayload> {
        const operationId = key.subName === undefined || key.subName === '' ? 'putLabel' : 'putLabelOfSubElement';
        return await this.client.put(pathOf(key), input, { operationId });
    }
}

/** contract.locales — the languages the environment offers, `GET /contract/locales`. */
export class LocalesResource {
    constructor(private readonly client: FetchClient) {}

    /** The languages a contract's words may be written in, canonical first: the one list the table and a locale file read. */
    async list(): Promise<ContractLocalesPayload> {
        return await this.client.get('/contract/locales', undefined, { operationId: 'listLocales' });
    }
}
