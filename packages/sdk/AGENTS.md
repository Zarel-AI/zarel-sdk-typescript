# AGENTS.md — @zarel-ai/sdk

The public TypeScript SDK (MIT, published). Zero runtime dependencies, native `fetch`, Node >= 18.

- `client.ts` builds three namespaces: `client.runtime.*` (`src/runtime/`, the runtime host and token),
  `client.contract.*` (`src/contract/`, the `.admin.` host and the contract token), both
  composed from `src/resources/*`, and `client.platform.*` (`src/platform/`, the tenant API on platform-api's public
  listener: an operator's token, or a platform key exchanged on its tenant's identity host; wire types by hand, operation map generated). Shared HTTP is `_internal/fetch-client.ts`.
- `src/generated/` is generated from the platform's published runtime and contract OpenAPI documents (and, for `client.platform`, its operation map from the platform document)
  — never edit it by hand; regenerate it when either document changes. `src/types/` is hand-written.
- It imports no other `@zarel-ai/*` package and has no runtime dependency, so own-key checks spell
  `Object.prototype.hasOwnProperty.call` rather than importing a helper.
- `fetch-client`: `X-Request-Id` is forwarded or generated; `Idempotency-Key` is generated for
  POST / PUT / PATCH once per request and reused across retries; retries default to 3, on
  408 / 429 / 500 / 502 / 503 / 504, timeouts and network errors, of a GET or of a write whose
  operation declares `Idempotency-Key` (the generated map's `idempotent`; any other write is sent
  once), and on such a write's `409 idempotent_write_in_progress`, honouring a clamped `Retry-After`
  (never its `409 idempotent_write_answer_not_repeatable`, whose next step is a new key);
  a 401 throws `ZarelAuthError` immediately — unless the plane's credential is an API key the SDK
  exchanged (`_internal/api-key-exchange.ts`), which is exchanged again and the request sent once
  more. `client.runtime.mcp` has its own `FetchClient` on the runtime host, carrying `mcpToken`.
- Errors: `ZarelError` → `ZarelAPIError` (`status`, `type`, `code`, `requestId`, `details`),
  `ZarelAuthError`, `ZarelTimeoutError`; the identity client's own are `IdentityRefusal` (RFC 6749 `code`, `status`)
  and `IdentityUnreachable`. The SDK covers the planes AND the tenant's identity provider (`src/identity/`).
- Type-level assertions in the tests are compiled by `tsconfig.assertions.json`, so a wrong type is
  a build failure, not a passing test.

## Testing

From `packages/sdk`: `npm install`, then `npm test` (jest over `tests/`) and `npm run build`.
