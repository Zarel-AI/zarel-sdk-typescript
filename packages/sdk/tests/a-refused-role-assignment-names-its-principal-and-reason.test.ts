// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * zarel-cloud#76 — a snapshot import whose role assignment was refused is read by `snapshotImportRefusals`, which every
 * caller that stops on a partial import (zarel-cloud's bootstrap, the seed scripts, the CLI) prints. It printed the
 * item's code and its fixed sentence alone, so a bootstrap that stopped on one told nobody whose assignment, which
 * role or which rule refused it. It names them now, from the item: never a value, only a principal, declared role
 * names and codes.
 */
import { snapshotImportRefusals } from '../src/resources/imports';
import type { WriteJob } from '../src/resources/write-jobs';

const job = (over: Partial<WriteJob>): WriteJob => ({
    id: '00000000-0000-4000-8000-000000000001',
    operation: 'imports/snapshot',
    state: 'succeeded',
    position: 1,
    item_count: 2,
    succeeded: 1,
    failed: 1,
    failure_code: null,
    result: null,
    created_at: '2026-12-17T00:00:00.000Z',
    settled_at: '2026-12-17T00:00:01.000Z',
    ...over,
} as WriteJob);

describe('snapshotImportRefusals', () => {
    it('names a refused assignment\'s principal, each role it did not grant and the refusing rule\'s code', () => {
        expect(snapshotImportRefusals(job({
            result: [
                { index: 0, status: 'created' },
                {
                    index: 1, status: 'failed', error_code: 'role_assignment_refused', error: 'A role assignment was refused.',
                    principal: 'deploy@api-key',
                    refusals: [{ role_name: 'credential_steward', reason: 'ASSIGNMENT_ROLE_NOT_FOUND' }],
                },
            ],
        }))).toEqual([
            'item 1: role_assignment_refused — A role assignment was refused. (principal deploy@api-key; role credential_steward: ASSIGNMENT_ROLE_NOT_FOUND)',
        ]);
    });

    it('an item that names no principal is still named by its roles, and a refused record by its code and sentence alone', () => {
        expect(snapshotImportRefusals(job({
            result: [
                { index: 0, status: 'failed', error_code: 'role_assignment_refused', error: 'A role assignment was refused.', refusals: [{ role_name: 'clerk', reason: 'grant_required' }] },
                { index: 1, status: 'failed', error_code: 'VALIDATION_ERROR', error: 'The item was refused.' },
            ],
        }))).toEqual([
            'item 0: role_assignment_refused — A role assignment was refused. (role clerk: grant_required)',
            'item 1: VALIDATION_ERROR — The item was refused.',
        ]);
    });

    it('a refused record names its entity beside its code', () => {
        expect(snapshotImportRefusals(job({
            result: [{ index: 16, status: 'failed', entity_name: 'claims', error_code: 'PERMISSION_DENIED', error: 'The item was refused.' }],
        }))).toEqual(['item 16 (claims): PERMISSION_DENIED — The item was refused.']);
    });
});
