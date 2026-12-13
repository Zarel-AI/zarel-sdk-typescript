// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { HealthPayload } from '../generated';

/**
 * The runtime plane's `GET /health` — a BARE body, DERIVED from the runtime API's OpenAPI document.
 * It was hand-written here while the document published an envelope the route never answered, so
 * the transport refused every health read as malformed.
 */
export type HealthResponse = HealthPayload;
