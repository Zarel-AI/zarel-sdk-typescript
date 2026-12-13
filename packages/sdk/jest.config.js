// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
    preset: 'ts-jest',
    // ts-jest compiles the tests under `tsconfig.test.json`, the same program that type-checks
    // them, not `tsconfig.json`, which leaves them out. This package is a public repository
    // snapshot, so it cannot take the root preset of the monorepo
    // (`lint-a-public-repository-is-self-contained`).
    transform: {
        '^.+\\.tsx?$': [
            'ts-jest',
            {
                tsconfig: '<rootDir>/tsconfig.test.json',
                diagnostics: { ignoreDiagnostics: [151001] },
            },
        ],
    },
    testEnvironment: 'node',
    roots: ['<rootDir>/tests'],
    testMatch: ['**/*.test.ts'],
    clearMocks: true,
};
