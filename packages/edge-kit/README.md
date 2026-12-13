# @zarel-ai/edge-kit

**What the DB-less edge processes share.** The payments edge and the channels edge each hold no database and no key: they ask
custody for what they need and keep only their own credential, in memory. The parts of that shape that do not depend on what an
edge serves are here, once:

- `CredentialHolder` — the edge's own credential for one scope, renewed before it ends and never written anywhere.
- `PairSupervisor` — keeps the scopes an edge serves equal to what custody holds a credential for.
- `DirectiveDiscovery` — a liveness stream plus a durable claimable list, so a lost frame loses nothing.
- `hostPinnedStreamingFetch` — the SDK's `fetch` for a tenant's runtime-api reached on the shard network.
- `edgeLogger` / `causeOf` — a log of a closed vocabulary of tokens: no address, secret or message can reach it.
- `required`, `integer`, `originOf`, `baseDomainOf`, `tenantOfHost`, `EdgeConfigError` — boot configuration that names a variable, never a value.

MIT.
