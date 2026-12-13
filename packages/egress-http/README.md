# @zarel-ai/egress-http

**An edge's HTTP client over the egress proxy.**

An edge process (the payments edge, the channels edge) holds no network access of its own: every call to a provider's API is
tunnelled (`CONNECT`) through the egress proxy its configuration names, which judges the address the connection reaches.

```ts
import { egressHttp } from '@zarel-ai/egress-http';

const http = egressHttp({ proxyUrl: 'http://egress-proxy:4750', timeoutMs: 10_000, maxBodyBytes: 1_048_576 });
const answer = await http.send({ method: 'POST', url: 'https://api.example.com/v1/x', headers: {}, body: '{}' });
```

- A response of **any status** resolves; a request that produced **no response** rejects. The caller reads a rejection as
  "may have been sent": a timeout, a reset after the body went out and a proxy refusing the destination look the same.
- Redirects are never followed: a 3xx is handed back as it is.
- The body is read whole under `maxBodyBytes`; a larger answer rejects.
- `parseProxyUrl` accepts `http://host:port` and nothing more.

MIT.
