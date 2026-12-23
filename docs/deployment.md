# Run and deploy

Use [.env.example](../.env.example) for local settings and [env-schema.ts](../src/server/env/env-schema.ts) for validation. Set `ACCEPTED_LANGUAGES`, `DEFAULT_LANGUAGE` and `CLIENT_API_URL` in every mode. The server defaults to `NODE_ENV=production` and `PORT=8080`. The Docker runtime sets `NODE_ENV=production` explicitly.

[Caching](caching.md) is opt-in. With `CACHE=true`, provide `REDIS_HOST`, `REDIS_PORT` and `REDIS_PASSWORD`. An empty password disables client authentication. `REDIS_CONNECTION_RETRIES` and `REDIS_READ_TIMEOUT_MS` default to `5` and `1000`. The [Compose file](../docker-compose.yaml) provides Redis with conditional writes and deletes.

`CLIENT_API_URL` is public. Use a URL reachable from both SSR and the browser, without credentials or tokens. Configure CORS on a cross-origin API. Keep `REDACT_LOGS=true` and production source maps disabled unless needed. Leave `DEBUG_TOKEN` unset to disable [per-request overrides](ssr.md#diagnose-a-request).

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm start
```

`pnpm test` builds `dist` and runs `tests/*.test.ts`. The starter ships without test cases. Use `pnpm build` for a build alone. `pnpm start` reads the process environment. `pnpm start:local` loads `.env` and rebuilds on changes. The [Dockerfile](../Dockerfile) installs production dependencies separately and starts the compiled server.

Build once and deploy the same artifact to all replicas. `dist/public/manifest.json` carries a unique `buildId`, even if `package.json` still says `0.0.0`. Both caches use this identifier. Production loads the renderer and public manifest once at startup. Visible browser tabs check `/health` and reload on a changed build. Avoid serving different builds behind the same health endpoint.

`pnpm dev` clears `dist` and waits for the browser manifest, SSR entry and development-only `dist/ssr/manifest.json`. The SSR loader uses this second manifest to reload compiled application modules. With `DEVELOPMENT_DEBUG=true` the development SSR server binds to `127.0.0.1`. Set `WDS_PORT` to override the development asset server's default port of `8081`.

Use `/health` for readiness. It exposes `ready`, `status`, `version`, `buildId` and `uptime` in milliseconds. Only `OK` is ready. `STARTING` and `DRAINING` return HTTP 503.

On `SIGINT` or `SIGTERM` the [server](../src/server/graceful-shutdown.ts) stops accepting new connections and ends live reload streams. The process exits as soon as active HTTP responses finish. Cache writes and Critical CSS generation can be interrupted. Unfinished reservations expire automatically.

If the server fails to close or exceeds `SHUTDOWN_BUDGET_MS`, the process exits with code `1`. Set the orchestrator's grace period above this limit.
