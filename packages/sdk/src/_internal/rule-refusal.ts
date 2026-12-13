// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { RuleRefusal } from '../types/rule-refusal';

/**
 * Parse `error.violation` off a `422 validation_violation` body, fail-closed: a rule's name and
 * its description, or undefined, which leaves an ordinary API error.
 */
export function parseRuleRefusal(raw: unknown): RuleRefusal | undefined {
    if (typeof raw !== 'object' || raw === null) return undefined;
    const { rule_name: ruleName, description, label } = raw as Record<string, unknown>;
    if (typeof ruleName !== 'string' || ruleName.length === 0) return undefined;
    if (typeof description !== 'string' || description.length === 0) return undefined;
    return { rule_name: ruleName, description, ...(typeof label === 'string' ? { label } : {}) };
}
