import { createApi } from '@app/services/api.service';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { pino } from 'pino';

import { closeServer, env, installTestRoutes, origin } from './ssr-fixture';

const SERVICE_UNAVAILABLE_STATUS = 503;
const { getDebugValue, redactLog } = await import('@server/utils');

await test('a failed API call keeps useful JSON fields and masks nested secrets in the log stream', async () => {
  const lines: Array<string> = [];
  const logger = pino(
    { hooks: { streamWrite: redactLog }, level: 'error' },
    { write: (line) => lines.push(line) },
  );
  const upstream = createServer((_, response) => {
    response.writeHead(SERVICE_UNAVAILABLE_STATUS).end();
  }).listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  try {
    const address = upstream.address();
    assert.ok(address && typeof address === 'object');
    const api = createApi(`http://127.0.0.1:${address.port}`, logger);
    const failure: unknown = await api
      .post('/profile', {
        name: 'example-user',
        password: 'private-password',
        profiles: [{ token: 'private-token' }],
      })
      .catch((error: unknown) => error);
    assert.ok(Error.isError(failure));
    const diagnostics = { error: getDebugValue(failure) };
    logger.error(diagnostics, failure.message);
    assert.match(JSON.stringify(diagnostics), /private-password/u);
    assert.match(lines.join(''), /example-user/u);
    assert.doesNotMatch(lines.join(''), /private-password|private-token/u);
  } finally {
    await upstream[Symbol.asyncDispose]();
  }
});

await test('invalid JSON and opaque request bodies are masked', () => {
  const config = { data: 'opaque-body' };
  const payload = {
    config,
    json: '{"name":"example","token":"hidden-value',
    msg: '[RedisCache] Connected',
    rows: '[{"data":"visible","password":"other-secret"}]',
  };
  const line = redactLog(JSON.stringify(payload));
  assert.doesNotMatch(line, /opaque-body|hidden-value|other-secret/u);
  assert.match(line, /visible/u);
  assert.match(line, /\[RedisCache\] Connected/u);
});

try {
  await test('non-Error rejections keep the public page and valid status codes', async (context) => {
    installTestRoutes(context, [
      {
        component: {
          fetchData(to) {
            const failure: unknown = to.query['plain'] ?? {
              message: 'Upstream failed',
              status: SERVICE_UNAVAILABLE_STATUS,
            };
            // oxlint-disable-next-line typescript/prefer-promise-reject-errors -- Exercise application code rejecting a non-Error.
            return Promise.reject(failure);
          },
        },
        path: '/',
      },
    ]);
    await Promise.all(
      ['failed', 'route', 'router'].map(async (reason) => {
        const plain = await fetch(`${origin}/en/?plain=${reason}`);
        assert.equal(plain.status, 500);
        assert.match(await plain.text(), /<span>500<\/span>/u);
      }),
    );
    const unavailable = await fetch(`${origin}/en/`);
    assert.equal(unavailable.status, SERVICE_UNAVAILABLE_STATUS);
    const html = await unavailable.text();
    assert.match(html, /<span>503<\/span>/u);
    assert.doesNotMatch(html, /Upstream failed/u);
  });

  await test('unreadable fields do not hide a valid fallback status', async (context) => {
    const error = Object.assign(new Error('Unavailable'), {
      statusCode: SERVICE_UNAVAILABLE_STATUS,
    });
    Object.defineProperty(error, 'status', {
      get() {
        throw new Error('Cannot read status');
      },
    });
    installTestRoutes(context, [
      { component: { fetchData: () => Promise.reject(error) }, path: '/' },
    ]);
    const response = await fetch(`${origin}/en/`);
    assert.equal(response.status, SERVICE_UNAVAILABLE_STATUS);
    assert.match(await response.text(), /<span>503<\/span>/u);
  });

  await test('unreadable error fields cannot break either error page', async (context) => {
    const error = new Error('Broken stack', {
      cause: new Proxy(
        {},
        {
          ownKeys() {
            throw new Error('Cannot inspect');
          },
        },
      ),
    });
    Object.defineProperty(error, 'stack', {
      get() {
        throw new Error('Cannot read stack');
      },
    });
    installTestRoutes(context, [
      { component: { fetchData: () => Promise.reject(error) }, path: '/' },
    ]);
    const production = await fetch(`${origin}/en/`);
    assert.equal(production.status, 500);
    assert.match(await production.text(), /<span>500<\/span>/u);
    env.IS_PROD = false;
    env.DEVELOPMENT_DEBUG = true;
    try {
      const development = await fetch(`${origin}/en/`);
      const html = await development.text();
      assert.equal(development.status, 500);
      assert.match(html, /Broken stack/u);
      assert.match(html, /\[Unavailable\]/u);
      assert.match(html, /<summary>request<\/summary>/u);
    } finally {
      env.IS_PROD = true;
      env.DEVELOPMENT_DEBUG = false;
    }
  });
} finally {
  await closeServer();
}
