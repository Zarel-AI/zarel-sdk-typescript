// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { Zarel } from '../src/client';

describe('records.availability', () => {
    const slots = { free: [{ from: '2026-12-07T09:00:00-03:00[America/Argentina/Buenos_Aires]', to: '2026-12-07T10:00:00-03:00[America/Argentina/Buenos_Aires]' }] };
    const make = (): { zarel: Zarel; fetchFn: jest.Mock } => {
        const fetchFn = jest.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ success: true, data: slots }), { status: 200, headers: { 'content-type': 'application/json' } })));
        return { zarel: new Zarel({ runtimeToken: 't', runtimeBaseUrl: 'https://api.test.com/v1', maxRetries: 0, fetch: fetchFn }), fetchFn };
    };

    it('asks the entity\'s availability path with the resource, the window, the duration and the step, and answers the slots', async () => {
        const { zarel, fetchFn } = make();
        await expect(zarel.runtime.records.availability('appointments', {
            resource: 7, from: '2026-12-07T00:00:00', to: '2026-12-08T00:00:00', duration: 1_800_000, step: 900_000,
        })).resolves.toEqual(slots);
        const url = new URL(String(fetchFn.mock.calls[0]![0]));
        expect(url.pathname).toBe('/v1/runtime/records/appointments/availability');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            resource: '7', from: '2026-12-07T00:00:00', to: '2026-12-08T00:00:00', duration: '1800000', step: '900000',
        });
    });

    it('sends no step when none is given: it defaults to the duration on the server', async () => {
        const { zarel, fetchFn } = make();
        await zarel.runtime.records.availability('appointments', { resource: '7', from: 'a', to: 'b', duration: 3_600_000 });
        expect(new URL(String(fetchFn.mock.calls[0]![0])).searchParams.has('step')).toBe(false);
    });
});
