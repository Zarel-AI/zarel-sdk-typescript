// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * A write a rule of the contract refused (`422 validation_violation`) reaches the client in the
 * rule's own words: `reason` is the rule's description, and `violation` names the rule with its words,
 * parsed fail-closed. That `RuleRefusal` is the OpenAPI projection's is held at compile time in
 * `confirmation-types-assignability.test.ts`, which `tsconfig.assertions.json` compiles.
 */
import type { components } from '../src/generated/runtime';
import { parseRuleRefusal } from '../src/_internal/rule-refusal';
import { apiErrorOf } from '../src/_internal/error-body';
import { thrownTextOf } from '../src/errors';

type GenViolation = NonNullable<
    NonNullable<
        components['schemas']['ErrorResponse']['error']
    >['violation']
>;

const WORDS: GenViolation = {
    rule_name: 'withdrawal_over_limit',
    description: 'Este retiro supera el tope que puede pedir una solicitud.',
    label: 'Retiro Sobre el Tope',
};

describe('a refused write carries its rule\'s words', () => {
    it('the 422 is read with its rule and its words, and the words are what a person reads', () => {
        const err = apiErrorOf(422, {
            error: { type: 'invalid_request', code: 'validation_violation', message: WORDS.description, request_id: 'r', violation: WORDS },
        }, { message: 'x', requestId: undefined }, new Set(['error']));
        expect(err.violation).toEqual(WORDS);
        expect(thrownTextOf(err)).toBe(WORDS.description);
    });

    it('a violation without a rule or without words is no violation', () => {
        expect(parseRuleRefusal({ ...WORDS, rule_name: '' })).toBeUndefined();
        expect(parseRuleRefusal({ rule_name: 'r' })).toBeUndefined();
        expect(parseRuleRefusal('withdrawal_over_limit')).toBeUndefined();
        const { label: _label, ...unlabelled } = WORDS;
        expect(parseRuleRefusal(unlabelled)).toEqual(unlabelled);
    });

    it('any other error carries none', () => {
        const err = apiErrorOf(400, { error: { type: 'invalid_request', code: 'validation_error', message: 'bad' } }, { message: 'x', requestId: undefined }, new Set(['error']));
        expect(err.violation).toBeUndefined();
    });
});
