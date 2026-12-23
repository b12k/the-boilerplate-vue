<img src="docs/the-boilerplate-vue.png" alt="The Boilerplate Vue" width="96" />

# The Boilerplate Vue

**Vue. TypeScript. Server rendering. A clear starting point.**

This starter connects Vue, Pinia and Vue Router to an Express server. Rspack builds the browser and server bundles. Replace [page-home.vue](src/app/pages/page-home.vue) to start your app. The landing page has no API calls, dedicated stores or shared UI components.

## Built into the foundation

| Feature                | What it gives you                                     |
| ---------------------- | ----------------------------------------------------- |
| SSR and route prefetch | Useful HTML and data before browser code runs         |
| Pinia hydration        | The browser starts with the server's state            |
| Request isolation      | Each SSR request has its own app, stores and services |
| Axios service          | One API address and automatic SSR cancellation        |
| Redis caches           | Reuse public page renders and critical CSS            |
| Critical CSS workers   | Run CSS analysis in a bounded Piscina pool            |
| Page assets            | Load the CSS and scripts needed for the rendered page |
| Unhead                 | Manage page titles, metadata and document language    |
| Tailwind CSS           | Style pages with utility classes                      |
| Server lifecycle       | Response budgets, health checks and graceful shutdown |

## Start in minutes

Use the Node.js version in [.nvmrc](.nvmrc). Install [Corepack](https://github.com/nodejs/corepack#manual-installs) if it is missing. Corepack selects the pnpm version from [package.json](package.json).

Clone this repository, then run these commands from its root:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:8080](http://localhost:8080). Installation creates `.env` from [.env.example](.env.example) when the file is absent. `PORT` defaults to `8080` and `WDS_PORT` to `8081`. The starter runs without Redis by default (`CACHE=false`). Keep this setting for development with HMR.

To test [caching](docs/caching.md) locally, stop `pnpm dev`, set `CACHE=true` in `.env`, start Redis with `pnpm docker:up` and run `pnpm start:local`. This enables both the render and Critical CSS caches using the local Redis settings in the template.

## Make it yours

1. [Replace the landing page](docs/getting-started.md) and set the public API address.
2. [Add a route](docs/routing.md), [register a store](docs/stores.md) and [access services](docs/services.md).
3. Review [server rendering](docs/ssr.md) and [cache keys](docs/caching.md) before serving personalized content.
4. [Deploy one build](docs/deployment.md) across all replicas.

See the [architecture map](docs/architecture.md) to find the entry points. The language prefix comes from the server. `/en/` opens the home page and unmatched paths such as `/en/missing` return HTTP 404.

## Build with confidence

```sh
pnpm check        # Types, code, styles, formatting, unused code and tests
pnpm check:test   # Run the Rstest suite once
pnpm start:local  # Build and run production locally with .env
pnpm build        # Create dist for deployment
pnpm stats        # Build and serve the browser bundle report
```

The browser build targets `esnext`. Stop `pnpm dev` before running commands that rebuild `dist`.

`pnpm check:test` runs [Rstest](https://rstest.rs/) without building `dist` or starting Redis. Use these examples as starting points:

- [Vue component](tests/client/action-link.test.ts): pass a URL and slot content to [ActionLink](src/app/components/action-link.vue), used twice on the [home page](src/app/pages/page-home.vue).
- [Vue page](tests/client/page-404.test.ts): render the 404 page to HTML and check that its home link keeps the current language.
- [Pinia store](tests/client/context.store.test.ts): hydrate separate stores for two languages.
- [API service](tests/client/api.service.test.ts): replace a pending request by `cancelKey` using a local Axios adapter.
- [Client router](tests/client/router.test.ts): navigate to an unknown URL.
- [Server configuration](tests/server/env.test.ts): check the cache default without Redis settings.

`pnpm deps:check` follows [.ncurc.json](.ncurc.json). Use `pnpm outdated` to include TypeScript. The current `vue-tsc` and SWC loader require the TypeScript 6 toolchain.
