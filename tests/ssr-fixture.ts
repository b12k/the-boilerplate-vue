import type { InitialState } from '@app/create-app';
import type { TestContext } from 'node:test';
import type { createRouter, RouteRecordRaw, RouterOptions } from 'vue-router';

import cookieParser from 'cookie-parser';
import express from 'express';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { beforeEach, mock } from 'node:test';
import nunjucks from 'nunjucks';

const debugToken = randomUUID();
const password = randomUUID();
// oxlint-disable-next-line node/no-process-env -- Set the test environment before importing the server.
Object.assign(process.env, {
  ACCEPTED_LANGUAGES: 'en',
  CACHE: 'true',
  CACHE_CRITICAL_CSS: 'false',
  CACHE_RENDER: 'true',
  CLIENT_API_URL: 'https://api.example.test',
  CLIENT_LIVE_RELOAD_PATH: 'dev-only',
  CLIENT_SECRET: 'undeclared-secret',
  DEBUG_TOKEN: debugToken,
  DEFAULT_LANGUAGE: 'en',
  DEVELOPMENT_DEBUG: 'false',
  LOG_LEVEL: 'silent',
  NODE_ENV: 'production',
  REDACT_LOGS: 'false',
  REDIS_HOST: 'cache.invalid',
  REDIS_PASSWORD: password,
  REDIS_PORT: '6379',
});

// Exercise a public page whose cache key deliberately ignores the query.
const { idempotencyConfig } = await import('@server/idempotency.config');
idempotencyConfig.paths = {
  '/:lang': () => 'public',
  '/:lang/:page': () => 'other',
};
const { env } = await import('@server/env');
const { cacheService, getCriticalCssKey, loggerService } =
  await import('@server/services');
const { RedisCache } = await import('@server/services/cache/redis.cache');
const {
  contextMiddleware,
  errorMiddleware,
  htmlSecurityMiddleware,
  languageMiddleware,
  sourceMapsMiddleware,
  ssrMiddleware,
} = await import('@server/middleware');
const { parseJson } = await import('@server/utils');

const cache = new Map<string, string>();
mock.method(RedisCache.prototype, 'get', (key: string) =>
  Promise.resolve(cache.get(key)),
);
mock.method(
  RedisCache.prototype,
  'deleteIfValue',
  (key: string, expected: string) =>
    Promise.resolve(cache.get(key) === expected && cache.delete(key)),
);
mock.method(
  RedisCache.prototype,
  'setIfValue',
  ({
    expectedValue,
    key,
    value,
  }: Parameters<typeof RedisCache.prototype.setIfValue>[0]) => {
    if (cache.get(key) !== expectedValue) return Promise.resolve(false);
    cache.set(key, value);
    return Promise.resolve(true);
  },
);

interface ErrorDiagnostics {
  context?: { isRenderCacheEnabled: boolean };
  env: { REDIS_PASSWORD: string };
  error: { cause: { code: string }; message: string; stack: string };
  request: { headers: Record<string, string>; trace: { index: string } };
  response: { req: { res: string } };
}
const errorLogs: Array<{ diagnostics: ErrorDiagnostics; message: string }> = [];

function installTestRoutes(
  context: TestContext,
  routes: Array<RouteRecordRaw>,
) {
  // The compiled renderer imports Vue Router through CommonJS.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const router = createRequire(import.meta.url)('vue-router') as {
    createRouter: typeof createRouter;
  };
  const create = router.createRouter;
  context.mock.method(router, 'createRouter', (options: RouterOptions) =>
    create({ ...options, routes }),
  );
}

function readClientContext(html: string) {
  const state = /window\.INITIAL_STATE = (?<state>.+);/u.exec(html)?.groups?.[
    'state'
  ];
  assert.ok(state);
  return parseJson<InitialState>(state).context;
}

const app = express();
nunjucks.configure(env.VIEWS_PATH, { autoescape: true, express: app });
app
  .set('view engine', 'njk')
  .use(loggerService)
  .use(cookieParser())
  .use('/public', sourceMapsMiddleware, (_request, response) =>
    response.sendStatus(200),
  )
  .use('/{:lang}', languageMiddleware, contextMiddleware)
  .get('/en/error', (request) => {
    Object.assign(request, {
      log: {
        error: (diagnostics: ErrorDiagnostics, message: string) => {
          errorLogs.push({ diagnostics, message });
        },
      },
      trace: { index: 123n, request, tags: ['search', 'preview'] },
    });
    throw new Error(`Render failed <script> ${password} ${debugToken}`, {
      cause: Object.assign(new Error('Upstream unavailable'), {
        _header: 'GET / HTTP/1.1\r\nX-Api-Key: private-upstream\r\n',
        code: 'UPSTREAM_FAILURE',
      }),
    });
  })
  .get('/en{/*path}', htmlSecurityMiddleware, ssrMiddleware)
  .use(errorMiddleware);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert.ok(address && typeof address === 'object');
const origin = `http://127.0.0.1:${address.port}`;

beforeEach(() => {
  cache.clear();
  errorLogs.length = 0;
});
async function closeServer() {
  await server[Symbol.asyncDispose]();
  mock.restoreAll();
}

export {
  cache,
  cacheService,
  closeServer,
  debugToken,
  env,
  errorLogs,
  getCriticalCssKey,
  installTestRoutes,
  origin,
  password,
  readClientContext,
};
