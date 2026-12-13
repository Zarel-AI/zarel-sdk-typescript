// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'tsup';

/** The workspace packages this one bundles: the one list, in the manifest, which `lint-an-import-is-declared-by-its-owning-package` reads too. */
const { inlinedAtBuild } = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as { inlinedAtBuild: string[] };
const INLINED = inlinedAtBuild.map((name) => new RegExp(`^${name}(/|$)`));

/**
 * `tsc` emits the whole package, file for file. What it cannot do is carry a private package's code into the tarball, so the
 * entries that import one (the two below, each a re-export of `@zarel-ai/wire`) are built again over it, JS and types, and
 * replace what `tsc` wrote: the rest of `dist/` imports them by relative path and finds the text inlined. Nothing in the
 * built output names `@zarel-ai/wire`.
 */
export default defineConfig({
    entry: ['src/tenant-host.ts', 'src/webhook-signature.ts'],
    format: ['cjs'],
    dts: { resolve: INLINED },
    noExternal: INLINED,
    tsconfig: 'tsconfig.build.json',
    clean: false,
    treeshake: true,
    outDir: 'dist',
});
