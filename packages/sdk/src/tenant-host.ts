// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
/**
 * A tenant's hosts and name: the one text is `@zarel-ai/wire`'s (`./tenant-host`), which the engine imports and this package
 * bundles at build (`inlinedAtBuild`), so the SDK and the services never carry two. This file is the entry the build bundles.
 */
export * from '@zarel-ai/wire/tenant-host';
