// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * An edge's one log chokepoint (QI-005): a line is an event NAME from a closed list and fields from a closed
 * list, each a bounded token, so no address and no provider secret can reach a log by construction.
 *
 * Nothing a request carried is ever a field: not a header, a body, a payer, a person, a URL or an error's message. A fault is
 * logged as its class name. A value that is not a short token of letters, digits and `_.:-` is dropped, which also drops
 * anything address-shaped (`@`) and anything that is a key (a secret is longer than a token and has the same characters, so the
 * length bound is what holds it: no field is one).
 */

const TOKEN = /^[A-Za-z0-9_.:-]{1,64}$/;

/** The class name of a thrown value: the only part of a fault that is logged. */
export const causeOf = (error: unknown): string => {
    const name = error instanceof Error ? error.name : typeof error;
    return TOKEN.test(name) ? name : 'Error';
};

export interface EdgeLogger<E extends string, F extends string> {
    /** The line one event is: JSON, with only the declared fields whose values are tokens. */
    readonly lineOf: (event: E, fields?: { readonly [K in F]?: string | number }) => string;
    /** The log of the running process: one line per event on stdout. */
    readonly stdoutLog: (event: E, fields?: { readonly [K in F]?: string | number }) => void;
}

/** A logger over a closed vocabulary: the events an edge may name and the fields a line may carry. */
export function edgeLogger<const E extends readonly string[], const F extends readonly string[]>(
    _events: E,
    fieldNames: F,
): EdgeLogger<E[number], F[number]> {
    const lineOf: EdgeLogger<E[number], F[number]>['lineOf'] = (event, fields = {}) => {
        const kept: Record<string, string | number> = {};
        // Read through a Map of the fields' own entries: a name no field set must answer `undefined`, never an inherited member.
        const given = new Map<string, string | number | undefined>(Object.entries(fields));
        for (const name of fieldNames) {
            const value = given.get(name);
            if (typeof value === 'number' && Number.isFinite(value)) kept[name] = value;
            else if (typeof value === 'string' && TOKEN.test(value)) kept[name] = value;
        }
        return JSON.stringify({ event, ...kept });
    };
    return { lineOf, stdoutLog: (event, fields): void => { process.stdout.write(`${lineOf(event, fields)}\n`); } };
}
