# oxlint-require-manual-proxy-redirect

An Oxlint plugin that requires a literal `redirect: 'manual'` option on every outbound `fetch()` call so credential-injecting proxies never automatically follow redirects.

## The Problem

By default, the Fetch API uses `redirect: 'follow'`. In an outbound credential proxy—such as a Worker or gateway that attaches an `Authorization` header, API token, or session cookie to allowlisted upstream requests—automatic redirect following creates a severe security hole:

- **SSRF allowlist bypass**: The proxy validates the initial URL (e.g., `api.example.com`) and attaches credentials, but an upstream `301`/`302`/`307`/`308` response redirects the runtime to an unapproved host, internal metadata endpoint, or disallowed path on the same origin.
- **Credential exfiltration**: Same-origin or same-host path redirects preserve the injected `Authorization` header verbatim (for example, redirecting from an allowed read-only path to an administrative endpoint on the same API host), and even cross-origin redirects bypass the proxy's outbound policy.
- **Silent overrides via object spreads**: Writing `{ redirect: 'manual', ...overrides }` or `{ redirect: 'manual', [key]: value }` lets caller-supplied options silently replace `'manual'` with `'follow'`.

Requiring an explicit, final literal `redirect: 'manual'` forces every redirect response back to the proxy or caller so redirects are never followed implicitly.

## Problematic Code

### Missing `redirect` option or dynamic options object

```ts
// Defaults to `redirect: 'follow'`
await fetch(authedRequest);
await fetch(authedRequest, { method: 'GET' });

// Options object cannot be statically verified to set `redirect: 'manual'`
await fetch(authedRequest, initOptions);
```

### Non-`'manual'` or non-literal `redirect` values

```ts
await globalThis.fetch(authedRequest, { redirect: 'follow' });
await fetch(authedRequest, { redirect: 'error' });
await fetch(authedRequest, { redirect: redirectMode });
```

### Spreads or computed properties after `redirect: 'manual'`

```ts
// `overrides` or `[key]` could overwrite `redirect`
await globalThis['fetch'](authedRequest, { redirect: 'manual', ...overrides });
await fetch(authedRequest, { redirect: 'manual', [key]: value });

// Computed property names are not allowed for `redirect`
await fetch(authedRequest, { ['redirect']: 'manual' });
```

## Safe Alternatives

### Pass a literal `redirect: 'manual'` as the final overriding property

```ts
const authed = new Request(request);
authed.headers.set('authorization', `Bearer ${token}`);

const response = await fetch(authed, { redirect: 'manual' });
```

```ts
// Place spreads BEFORE `redirect: 'manual'` so they cannot override it
const response = await fetch(authed, { ...requestInit, redirect: 'manual' });
```

### Non-global binding `.fetch()` calls are unaffected

Service bindings and custom client methods (such as `env.ASSETS.fetch(request)`) are not flagged:

```ts
const asset = await env.ASSETS.fetch(request);
```

## Usage

Install the plugin alongside `oxlint`:

```sh
npm install -D oxlint oxlint-require-manual-proxy-redirect
```

Add it to your `.oxlintrc.json`:

```json
{
  "jsPlugins": ["oxlint-require-manual-proxy-redirect"],
  "rules": {
    "oxlint-require-manual-proxy-redirect/require-manual-proxy-redirect": "error"
  }
}
```

In repositories that contain both proxy and non-proxy code, scope the rule to your credential proxy modules using `overrides`:

```json
{
  "jsPlugins": ["oxlint-require-manual-proxy-redirect"],
  "overrides": [
    {
      "files": ["src/proxy/**/*.ts"],
      "rules": {
        "oxlint-require-manual-proxy-redirect/require-manual-proxy-redirect": "error"
      }
    }
  ]
}
```

You can also import the rule definition directly to compose it into a custom plugin:

```js
import { rule } from 'oxlint-require-manual-proxy-redirect';

export default {
  meta: { name: 'my-plugin' },
  rules: {
    'require-manual-proxy-redirect': rule,
  },
};
```

## Development

```sh
npm install
npm test
```

## License

MIT © Brendan Irvine-Broque — see [LICENSE](LICENSE).
