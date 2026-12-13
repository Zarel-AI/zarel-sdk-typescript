// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// contract.labels — one label row of one element in one locale.
// GET/PUT on /contract/labels/{locale}/{element_type}/{element_name}[/{sub_name}]: the semantic plane's
// granular write, an edit of the caller's draft like any other, charged by what it changes.

import type { FetchClient } from '../../_internal/fetch-client';
import type { ContractLabelPayload, ContractLabelWritePayload } from '../../generated';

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
