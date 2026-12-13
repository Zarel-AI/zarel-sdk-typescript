// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { Zarel } from '../src/client';
import { ZarelAPIError, ZarelError } from '../src/errors';

type MockFetch = jest.Mock<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>;

function answering(status: number, body: unknown, headers: Record<string, string> = {}): { zarel: Zarel; fetchFn: MockFetch } {
    const fetchFn: MockFetch = jest.fn<Promise<Response>, [input: string | URL | Request, init?: RequestInit]>().mockImplementation(() => Promise.resolve(new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json', ...headers },
    })));
    const zarel = new Zarel({ runtimeToken: 'test-token', runtimeBaseUrl: 'https://api.test.com/v1', maxRetries: 0, fetch: fetchFn });
    return { zarel, fetchFn };
}

const sentHeaders = (fetchFn: MockFetch): Record<string, string> => fetchFn.mock.calls[0]![1]!.headers as Record<string, string>;

describe('records — a version read, and stated', () => {
    it('getVersioned answers the record and its version, unquoted', async () => {
        const { zarel } = answering(200, { success: true, data: { id: 7 } }, { ETag: '"1001"' });
        await expect(zarel.runtime.records.getVersioned('items', 7)).resolves.toEqual({ record: { id: 7 }, version: '1001' });
    });

    it.each([['no ETag', {}], ['a weak ETag', { ETag: 'W/"1001"' }]])('getVersioned refuses %s: no write could state it', async (_what, headers) => {
        const { zarel } = answering(200, { success: true, data: { id: 7 } }, headers);
        await expect(zarel.runtime.records.getVersioned('items', 7)).rejects.toBeInstanceOf(ZarelError);
    });

    it('update sends expectedVersion as If-Match, a strong tag, beside a confirmation', async () => {
        const { zarel, fetchFn } = answering(200, { success: true, data: { id: 7 } });
        await zarel.runtime.records.update('items', 7, { title: 'b' }, { expectedVersion: '1001', confirmationToken: 'tok' });
        expect(sentHeaders(fetchFn)).toEqual(expect.objectContaining({ 'If-Match': '"1001"', 'X-Zarel-Confirmation-Token': 'tok' }));
    });

    it('delete sends expectedVersion as If-Match', async () => {
        const { zarel, fetchFn } = answering(200, { success: true, data: { id: 7 } });
        await zarel.runtime.records.delete('items', 7, { expectedVersion: '1001' });
        expect(sentHeaders(fetchFn)).toEqual(expect.objectContaining({ 'If-Match': '"1001"' }));
    });

    it('without expectedVersion, no If-Match is sent', async () => {
        const { zarel, fetchFn } = answering(200, { success: true, data: { id: 7 } });
        await zarel.runtime.records.update('items', 7, { title: 'b' });
        expect(sentHeaders(fetchFn)).not.toHaveProperty('If-Match');
    });

    it('a stale version rejects with the 412, once, and the row as it is now', async () => {
        const { zarel, fetchFn } = answering(412, {
            error: { type: 'precondition_failed', code: 'record_version_mismatch', message: 'moved', request_id: 'r' },
            current: { id: 7, title: 'now' },
        });
        const refused = await zarel.runtime.records.update('items', 7, { title: 'b' }, { expectedVersion: '1000' }).catch((e: unknown) => e);
        expect(refused).toBeInstanceOf(ZarelAPIError);
        expect(refused).toMatchObject({ status: 412, code: 'record_version_mismatch', details: { current: { id: 7, title: 'now' } } });
        expect(fetchFn).toHaveBeenCalledTimes(1);
    });
});
