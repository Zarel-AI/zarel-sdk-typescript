// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
'use strict';

/** The workspace packages this one bundles: the one list, in the manifest, which `lint-an-import-is-declared-by-its-owning-package` reads too. */
const { inlinedAtBuild = [] } = require('./package.json');

/** One declaration bundle: `filePath`'s types, with the packages of `inlinedAtBuild` carried inside, written to `outFile`. `noCheck`: `tsc --noEmit` has typechecked the sources, and a re-check of the output would read it without the `types` the package's own tsconfig names. */
const entry = (filePath, outFile) => ({ filePath, outFile, noCheck: true, libraries: { inlinedLibraries: inlinedAtBuild }, output: { exportReferencedTypes: false } });

/**
 * The declarations of the tarball, bundled by dts-bundle-generator, a declaration bundler whose output is the same on every run
 * (tsup's own `dts` loads modules in parallel and the member order of some unions follows the load timing). tsup builds the JS.
 * The one `.d.ts` per entry is what `exports` names.
 */
module.exports = {
    compilationOptions: { preferredConfigPath: 'tsconfig.build.json', followSymlinks: false },
    entries: [
        entry('src/tenant-host.ts', 'dist/tenant-host.d.ts'),
        entry('src/webhook-signature.ts', 'dist/webhook-signature.d.ts'),
    ],
};
