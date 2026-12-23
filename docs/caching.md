# Cache public pages

`CACHE` defaults to `false` in every environment. The server skips Redis configuration and connections in this mode. Keep caching off during development so SSR picks up edits immediately.

Set `CACHE=true` and supply `REDIS_HOST`, `REDIS_PORT` and `REDIS_PASSWORD` to enable caching. Both caches default to `true` with a 24-hour lifetime. Set `CACHE_RENDER=false` to disable shared HTML or `CACHE_CRITICAL_CSS=false` to disable CSS extraction and caching.

If both individual switches are off, the server still validates the Redis settings but defers connecting until a [diagnostic request](ssr.md#diagnose-a-request) uses a cache. The first such request can miss while the connection opens. During an outage the server keeps serving pages. After the configured connection attempts, a read following a five-second cooldown starts another attempt.

## Render keys

[idempotency.config.ts](../src/server/idempotency.config.ts) matches the language-prefixed path. The first matching pattern wins. The default rule only shares the home page without application query parameters. To share a public article, add a rule such as:

```ts
'/:lang/articles/:id': ({ query }, params) =>
  Object.keys(query).length === 0 &&
  JSON.stringify([params['lang'], 'article', params['id']]),
```

`beforeCompute` and `afterCompute` can supply a prefix and suffix or return `false` to bypass caching. A falsy path result also bypasses caching. Include every input that changes HTML, head tags or store data. Leave personalized routes out of the rules. The current request context is attached separately, but any private data rendered into HTML or other stores would still be shared.

Only successful HTTP 200 renders with a key are eligible. An unhandled Vue component error discards the partial HTML and releases the reservation. Return `false` from the key rule to bypass the render cache. Concurrent requests briefly wait for an existing reservation before rendering independently. Each reservation has a unique owner so an expired writer cannot overwrite the new result.

## Critical CSS and headers

The CSS key includes the rendered markup and CSS files. Very dynamic pages may produce many entries. Limit that cost with `CACHE_CRITICAL_CSS_TTL_SEC` or disable CSS caching. The first request uses the full stylesheet. A bounded worker pool computes CSS after the response.

Inspect `X-Cache-Render-Status` and `X-Cache-Critical-Css-Status`: `OFF` means caching was disabled or inapplicable for this request, `BYPASS` means no render rule accepted it, `MISS` means no completed entry was used (including when Redis is offline) and `HIT` means a cached entry was served.
