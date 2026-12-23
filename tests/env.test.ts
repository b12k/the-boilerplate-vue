import { parseEnv } from '@server/env/env-schema';
import cookieParser from 'cookie-parser';
import express from 'express';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';

const STREAM_TIMEOUT_MS = 3000;
const debugToken = randomUUID();

const baseSettings = {
  ACCEPTED_LANGUAGES: 'en',
  CLIENT_API_URL: 'https://api.example.test',
  DEFAULT_LANGUAGE: 'en',
};
// oxlint-disable-next-line node/no-process-env -- Load the server settings in development mode.
Object.assign(process.env, {
  ...baseSettings,
  CACHE: 'false',
  DEBUG_TOKEN: debugToken,
  DEVELOPMENT_DEBUG: 'false',
  NODE_ENV: 'development',
});

const { clientEnv, env, getClientEnv } = await import('@server/env');
const { closeLiveReloadConnections, liveReload } =
  await import('@server/utils/live-reload');
const { redactLog } = await import('@server/utils/redact');

await test('caching is opt-in and requires Redis even with both caches off', () => {
  const defaults = parseEnv(baseSettings);
  assert.equal(defaults.CACHE, false);
  assert.equal('INTERNAL_REDIS_URL' in defaults, false);
  const enabled = { ...baseSettings, CACHE: 'true' };
  assert.throws(
    () =>
      parseEnv({
        ...enabled,
        CACHE_CRITICAL_CSS: 'false',
        CACHE_RENDER: 'false',
      }),
    /REDIS_HOST.*REDIS_PASSWORD.*REDIS_PORT/su,
  );
  const configured = parseEnv({
    ...enabled,
    REDIS_HOST: 'localhost',
    REDIS_PASSWORD: '',
    REDIS_PORT: '6379',
  });
  assert.ok(configured.CACHE);
  assert.equal(configured.INTERNAL_REDIS_URL, 'redis://localhost:6379');
  assert.equal(configured.CACHE_CRITICAL_CSS, true);
  assert.equal(configured.CACHE_RENDER, true);
});

await test('a request cannot enable caches when CACHE is off', async () => {
  const { buildContext } = await import('@server/services');
  const server = express()
    .use(cookieParser())
    .get('/', (request, response) => {
      const {
        isCriticalCssCacheEnabled,
        isDebug,
        isEnvOverridden,
        isRenderCacheEnabled,
      } = buildContext(request);
      response.json({
        isCriticalCssCacheEnabled,
        isDebug,
        isEnvOverridden,
        isRenderCacheEnabled,
      });
    })
    .listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const result = await fetch(`http://127.0.0.1:${address.port}/`, {
      headers: {
        DEBUG_TOKEN: debugToken,
        ENV_OVERRIDES: JSON.stringify({
          CACHE_CRITICAL_CSS: true,
          CACHE_RENDER: true,
        }),
      },
    });
    assert.deepEqual(await result.json(), {
      isCriticalCssCacheEnabled: false,
      isDebug: true,
      isEnvOverridden: true,
      isRenderCacheEnabled: false,
    });
  } finally {
    await server[Symbol.asyncDispose]();
  }
});

await test('development exposes only client settings and enables live reload', () => {
  assert.deepEqual(clientEnv, {
    CLIENT_API_URL: env.CLIENT_API_URL,
    CLIENT_LIVE_RELOAD_PATH: '__live-reload',
    CLIENT_VERSION: env.CLIENT_VERSION,
  });
});

await test('live reload streams can end before the server stops', async () => {
  const server = express().use(liveReload).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const stream = await fetch(
      `http://127.0.0.1:${address.port}/__live-reload`,
      {
        signal: AbortSignal.timeout(STREAM_TIMEOUT_MS),
      },
    );
    assert.equal(stream.headers.get('content-type'), 'text/event-stream');
    closeLiveReloadConnections();
    assert.equal(await stream.text(), 'data:\n\n');
  } finally {
    server.closeAllConnections();
    await server[Symbol.asyncDispose]();
  }
});

await test('private setting names are matched anywhere, in any case', () => {
  const settings = {
    API_Hidden: 'private',
    clientSecretKey: 'private',
    INTERNAL_HOST: 'private',
    LOG_LEVEL: 'warn',
    MY_PASSWORD_HASH: 'private',
    token: 'private',
  };
  assert.doesNotMatch(redactLog(JSON.stringify(settings)), /"private"/u);
  assert.deepEqual(
    getClientEnv({
      CLIENT_API_URL: env.CLIENT_API_URL,
      CLIENT_SECRET: 'private',
      CLIENT_UserTokenHint: 'private',
      PORT: env.PORT,
    }),
    { CLIENT_API_URL: env.CLIENT_API_URL },
  );
});
