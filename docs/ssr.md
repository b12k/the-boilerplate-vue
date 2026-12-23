# Rendering and diagnostics

The [SSR middleware](../src/server/middleware/ssr.middleware.ts) reads a cached public render or invokes the Vue renderer. It combines the result with the current request context, page assets and a fresh script nonce. `SSR_RESPONSE_BUDGET_MS` limits response preparation. Client disconnects and expired budgets cancel in-flight requests through the app's Axios client.

`useStore('context')` exposes `lang`, `device.type`, `baseUrl`, `buildId`, `url`, `query` and `env`. The initial URL and query describe the request that created the app. Use Vue Router to read the current location after navigation.

## Client settings

SSR and the browser use the same `context.env`. Only validated or derived keys starting with `CLIENT_` can enter it. Add new settings to [env-schema.ts](../src/server/env/env-schema.ts). Names containing `PASSWORD`, `TOKEN`, `SECRET`, `INTERNAL` or `HIDDEN` in any letter case are excluded even with this prefix. Keep secrets out of the values of public settings, rendered markup and other Pinia stores.

- `CLIENT_API_URL` sets the base URL for the app's Axios service.
- `CLIENT_VERSION` comes from `package.json`. The server keeps `IS_PROD` out of the initial state.
- In development, `CLIENT_LIVE_RELOAD_PATH` defaults to `__live-reload`. The browser reloads the document when the SSR server restarts and skips version polling while live reload is enabled. HMR handles component edits separately. Production omits the live reload script and path.

## Diagnose a request

Every failure writes one error log with the full request, response, SSR context, error and environment. Repeated objects point to their first occurrence. Unreadable fields are marked `[Unavailable]`. `REDACT_LOGS=true` masks credentials, cookies, settings with private names and sensitive fields inside serialized JSON, including outgoing Axios request bodies.

Set `DEVELOPMENT_DEBUG=true` with `NODE_ENV=development` to render [500-development.njk](../src/server/views/500-development.njk) on a failure. In this mode the SSR server listens only on `127.0.0.1`. The page shows the message, the stack and the same diagnostics as the error log, unredacted, with Highlight.js from a CDN for syntax highlighting. Keep it off shared proxies and tunnels. It reloads when the development server restarts. Any other environment serves [500.njk](../src/server/views/500.njk) without diagnostics.

In production, set `DEBUG_TOKEN` to a private UUID and send the matching token with the request to use the controls below. Prefer a header: a token in a URL can reach logs and browser history. The server reads controls from cookies, headers and query parameters, in that order. It removes them from the public URL and query in the initial state.

Send `ENV_OVERRIDES` as a JSON object. For example, `{"CACHE_RENDER":false}` bypasses the render cache for this request. To test a different API path, use `{"CLIENT_API_URL":"https://api.example.com/preview"}` if your configured API is on `https://api.example.com`.

With `CACHE=true` on the server, authorized requests can set `CACHE_RENDER` and `CACHE_CRITICAL_CSS` independently to `true` or `false`. The server-wide `CACHE` switch cannot be overridden. Overriding `CLIENT_API_URL` or the boolean `SERVE_SOURCE_MAPS` bypasses both caches. Invalid JSON, unknown keys, credentials or a change of API origin invalidate the entire override. No override changes the settings of other requests or replicas.

To **update a shared entry**, send `REFRESH_RENDER_CACHE=true` to recompute a matching public render or `REFRESH_CRITICAL_CSS_CACHE=true` to regenerate CSS after the response.
