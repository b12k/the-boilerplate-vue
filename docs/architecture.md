# Where to make changes

| Concern                                      | Entry point                                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| HTTP routing and static assets               | [server.ts](../src/server/server.ts)                                                               |
| HTTP server shutdown                         | [graceful-shutdown.ts](../src/server/graceful-shutdown.ts)                                         |
| Request context and diagnostic overrides     | [context-builder.service.ts](../src/server/services/context-builder.service.ts)                    |
| SSR response, deadlines and caching          | [ssr.middleware.ts](../src/server/middleware/ssr.middleware.ts)                                    |
| Shared Vue, Pinia, router and services setup | [create-app.ts](../src/app/create-app.ts)                                                          |
| Server prefetch, HTML, head and state        | [server.entry.ts](../src/app/server.entry.ts)                                                      |
| Browser hydration and later navigation       | [browser.entry.ts](../src/app/browser.entry.ts)                                                    |
| Route definitions and page hooks             | [routes.ts](../src/app/router/routes.ts), [prefetch-route.ts](../src/app/router/prefetch-route.ts) |
| Document shell and nonce-bearing scripts     | [index.njk](../src/server/views/index.njk)                                                         |
| Initial and per-page asset lists             | [rspack/utils.ts](../rspack/utils.ts)                                                              |

Each uncached SSR request creates an app with its own stores, router, head and services. The browser receives the rendered page and JSON state. It hydrates once, then runs page hooks on client navigation. Keep request-specific values out of module-level variables.

The [routing](routing.md), [store](stores.md) and [service](services.md) examples use the same example API. Only copy the parts your project needs.
