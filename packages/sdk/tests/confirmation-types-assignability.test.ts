// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
// The public confirmation types are an OpenAPI projection, not a
// second hand-authored source of truth. This is a COMPILE-TIME assertion: if the
// spec renames `guards`, adds a required field to a guard, or changes a type, the
// aliases below stop holding and this file fails to type-check → the suite fails.
//
// `guards` is asserted MUTUALLY assignable at the element level: one direction
// alone would let the spec grow a field the SDK silently drops (or the SDK invent
// one the server never sends).
import type { components } from '../src/generated/runtime';
import type { ConfirmationChallenge, ConfirmationGuard, PendingPersonDecision } from '../src/types/confirmation';
import type { RuleRefusal } from '../src/types/rule-refusal';
import { parseConfirmationChallenge, parsePendingPersonDecision } from '../src/_internal/confirmation';

type GenChallenge = NonNullable<
    NonNullable<
        components['responses']['ConfirmationRequired']['content']['application/json']['error']
    >['confirmation']
>;
type GenGuard = GenChallenge['guards'][number];

type Extends<A, B> = A extends B ? true : false;

const _guardFwd: Extends<ConfirmationGuard, GenGuard> = true;
const _guardBack: Extends<GenGuard, ConfirmationGuard> = true;
// The challenge's own fields. `token` is optional on the wire but REQUIRED here:
// the SDK surfaces a challenge only when it can be round-tripped, so the public
// type is the narrower one (assignable to the wire type, not from it).
const _guardsFwd: Extends<ConfirmationChallenge['guards'], readonly GenGuard[]> = true;
const _token: Extends<ConfirmationChallenge['token'], NonNullable<GenChallenge['token']>> = true;
const _expiresAt: Extends<ConfirmationChallenge['expires_at'], GenChallenge['expires_at']> = true;
void _guardFwd; void _guardBack; void _guardsFwd; void _token; void _expiresAt;

// The pending decision a key is answered with, mutually assignable with the wire shape.
type GenPending = NonNullable<
    NonNullable<
        components['responses']['ConfirmationRequired']['content']['application/json']['error']
    >['pending_decision']
>;
// Field by field, as the challenge's: the SDK's `guards` is readonly, the generated one is not.
type Same<A, B> = Extends<A, B> extends true ? Extends<B, A> : false;
const _pendingKeys: Same<keyof PendingPersonDecision, keyof GenPending> = true;
const _pendingId: Same<PendingPersonDecision['id'], GenPending['id']> = true;
const _pendingPrompt: Same<PendingPersonDecision['prompt'], GenPending['prompt']> = true;
const _pendingGuards: Extends<PendingPersonDecision['guards'], readonly GenPending['guards'][number][]> = true;
const _pendingGuard: Same<PendingPersonDecision['guards'][number], GenPending['guards'][number]> = true;
const _pendingExpiry: Same<PendingPersonDecision['expires_at'], GenPending['expires_at']> = true;
void _pendingKeys; void _pendingId; void _pendingPrompt; void _pendingGuards; void _pendingGuard; void _pendingExpiry;

// The rule that refused a write, from a `422 validation_violation`, mutually assignable with the wire shape.
type GenViolation = NonNullable<
    NonNullable<
        components['schemas']['ErrorResponse']['error']
    >['violation']
>;
const _violationFwd: Extends<RuleRefusal, GenViolation> = true;
const _violationBack: Extends<GenViolation, RuleRefusal> = true;
void _violationFwd; void _violationBack;

describe('confirmation types are codegen-derived', () => {
    it('a parsed challenge is assignable to the generated wire shape', () => {
        const wire: GenChallenge = {
            guards: [{ name: 'confirm_over_approval', prompt: 'Approve over the ceiling?' }],
            token: 'zct1.aaa.bbb',
            expires_at: '2026-07-27T12:00:00.000Z',
        };
        const parsed = parseConfirmationChallenge(wire);
        expect(parsed).toBeDefined();
        // Assigning back to the generated type only compiles if the alias holds.
        const roundTrip: GenChallenge = {
            guards: [...parsed!.guards],
            token: parsed!.token,
            expires_at: parsed!.expires_at,
        };
        expect(roundTrip).toEqual(wire);
    });

    it('a pending decision parses off the wire shape, and an incomplete one does not', () => {
        const wire: GenPending = {
            id: '0b7e1c1e-6c55-4a4e-9a3e-2b0f6c1d9e10',
            prompt: 'Delete this environment?',
            guards: [{ name: 'confirm_environment_deletion', prompt: 'Delete this environment?' }],
            expires_at: '2026-11-05T19:20:00.000Z',
        };
        expect(parsePendingPersonDecision(wire)).toEqual(wire);
        expect(parsePendingPersonDecision({ ...wire, id: '' })).toBeUndefined();
        expect(parsePendingPersonDecision({ ...wire, guards: [] })).toBeUndefined();
    });
});
