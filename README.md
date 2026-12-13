# zarel-sdk-typescript

The TypeScript SDK for [Zarel](https://zarel.ai), a platform for building AI agents.
What the agent can do and who authorizes it is in a contract, and an engine checks each action against it before it runs: code, not AI.

| package | what it is |
|---|---|
| [`@zarel-ai/sdk`](packages/sdk) | One `Zarel` client with two namespaces: `client.runtime.*` (records, tools, conversation, flows, traces, …) and `client.contract.*` (the contract: entities, roles, authorization, …). Zero runtime dependencies: native `fetch`, Node 22.12+ and browsers. |
| [`@zarel-ai/edge-kit`](packages/edge-kit) | What the DB-less edge processes (payments, channels) share: the in-memory credential holder, the supervisor that keeps the served scopes equal to custody's, directive discovery, the host-pinned streaming fetch, the closed-vocabulary log and the boot configuration readers. |
| [`@zarel-ai/egress-http`](packages/egress-http) | An edge's HTTP client over the egress proxy: every call to a provider's API is tunnelled through the proxy that judges the address. |

Each package's README shows how to use it.

## Building and testing

```bash
cd packages/sdk   # or packages/edge-kit, packages/egress-http
npm install
npm test
npm run build
```

The request and response types in `packages/sdk/src/generated/` are generated from the Zarel API's
OpenAPI documents and are not edited by hand. A change to them arrives with a release of this
repository.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Every commit needs a `Signed-off-by:` line, under the
[Developer Certificate of Origin](DCO).

## License

MIT © 2026 Nicolas Moreno. See [LICENSE](LICENSE).
