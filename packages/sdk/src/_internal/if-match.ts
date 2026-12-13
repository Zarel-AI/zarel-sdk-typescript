// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno

/** A version as the strong entity tag `If-Match` states. */
export const ifMatch = (version: string): Record<string, string> => ({ 'If-Match': `"${version}"` });
