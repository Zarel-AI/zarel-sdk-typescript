// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * The rule that refused a write, from a `422 validation_violation`: a `deny` check or a window
 * limit of the contract, with the words the contract declares for it in the caller's locale. The same
 * words are the error's `reason`, so a client that shows the reason and one that reads the rule say
 * the same thing.
 *
 * Hand-authored, as the confirmation types are, and pinned against `generated/runtime.ts` by a
 * compile-time test.
 */
export interface RuleRefusal {
    /** The rule's name in the contract: what a client branches on, never the words. */
    readonly rule_name: string;
    /** What the refused person is told: the rule's `description`, or the platform's sentence. */
    readonly description: string;
    /** The rule's `label`, when the contract declares one. */
    readonly label?: string;
}
