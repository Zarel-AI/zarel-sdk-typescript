// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// `AUDIT_LOG_NAMES` is the published `{log}` enum as a value. A COMPILE-TIME assertion, checked by
// `tsconfig.assertions.json`: `satisfies` in the source refuses a member the document does not
// publish, and this file refuses a member the document publishes that the list lacks — so a chain
// the API serves can always be named, and none it does not can.
import { AUDIT_LOG_NAMES, type AuditLogName } from '../src/resources/audit';

type Extends<A, B> = [A] extends [B] ? true : false;

const _total: Extends<AuditLogName, (typeof AUDIT_LOG_NAMES)[number]> = true;
const _published: Extends<(typeof AUDIT_LOG_NAMES)[number], AuditLogName> = true;

describe('AUDIT_LOG_NAMES is the published {log} enum', () => {
    it('is held at compile time (tsconfig.assertions.json)', () => {
        expect([_total, _published]).toEqual([true, true]);
    });
});
