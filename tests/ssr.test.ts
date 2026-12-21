import assert from 'node:assert/strict';
import { suite, test } from 'node:test';

import {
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
} from './ssr-fixture';

const { redactLog } = await import('@server/utils');

try {
  await suite('SSR diagnostics', async () => {
    await test('a cache hit only includes the current public context', async () => {
      const first = await fetch(
        `${origin}/en/?tab=private-first&DEBUG_TOKEN=${debugToken}`,
      );
      assert.equal(first.status, 200);
      const context = readClientContext(await first.text());
      assert.deepEqual(context.env, {
        CLIENT_API_URL: env.CLIENT_API_URL,
        CLIENT_VERSION: env.CLIENT_VERSION,
      });
      assert.deepEqual(context.query, { tab: 'private-first' });
      assert.equal(context.url, '/?tab=private-first');
      assert.doesNotMatch(
        JSON.stringify(context),
        /isDebug|isEnvOverridden|canServeSourceMaps|isProd|IS_PROD|NODE_ENV|Cache|cache\.invalid|MANIFEST_PATH/u,
      );
      const [entry] = cache.values();
      assert.ok(typeof entry === 'string');
      assert.doesNotMatch(
        entry,
        /private-first|"context":|"currentRoute":|REDIS_HOST|server-info/u,
      );
      assert.ok(!entry.includes(password) && !entry.includes(debugToken));

      const second = await fetch(`${origin}/en/?tab=public-second`);
      const html = await second.text();
      assert.equal(second.headers.get('X-Cache-Render-Status'), 'HIT');
      assert.notEqual(
        first.headers.get('Content-Security-Policy'),
        second.headers.get('Content-Security-Policy'),
      );
      assert.match(html, /public-second/u);
      assert.ok(
        readClientContext(html).env.CLIENT_API_URL === env.CLIENT_API_URL,
      );
      assert.doesNotMatch(
        html,
        /private-first|isContextPatched|<summary|REDIS_HOST/u,
      );
    });

    await test('a cache override only bypasses the developer request', async () => {
      const url = `${origin}/en/`;
      const first = await fetch(url);
      await first.text();
      const debug = await fetch(url, {
        headers: {
          DEBUG_TOKEN: debugToken,
          ENV_OVERRIDES: JSON.stringify({ CACHE_RENDER: false }),
        },
      });
      assert.equal(debug.headers.get('X-Cache-Render-Status'), 'OFF');
      const ordinary = await fetch(url);
      assert.equal(ordinary.headers.get('X-Cache-Render-Status'), 'HIT');
      assert.doesNotMatch(await ordinary.text(), /server-info|CACHE_RENDER/u);
    });

    await test('a developer can enable just the CSS cache for one request', async (context) => {
      context.mock.method(cacheService.criticalCss, 'read', () =>
        Promise.resolve({ content: 'body{}', isPending: false }),
      );
      const url = `${origin}/en/`;
      const headers = {
        ENV_OVERRIDES: JSON.stringify({
          CACHE_CRITICAL_CSS: true,
          CACHE_RENDER: false,
        }),
      };
      const debug = await fetch(url, {
        headers: { ...headers, DEBUG_TOKEN: debugToken },
      });
      assert.equal(debug.headers.get('X-Cache-Critical-Css-Status'), 'HIT');
      assert.equal(debug.headers.get('X-Cache-Render-Status'), 'OFF');
      const ordinary = await fetch(url, { headers });
      assert.equal(ordinary.headers.get('X-Cache-Critical-Css-Status'), 'OFF');
      assert.equal(ordinary.headers.get('X-Cache-Render-Status'), 'MISS');
    });

    await test('only authorized, same-origin overrides change the API URL', async () => {
      const url = `${origin}/en/`;
      const apiUrl = 'https://api.example.test/preview';
      const valid = JSON.stringify({ CLIENT_API_URL: apiUrl });
      const unauthorized = await fetch(url, {
        headers: { ENV_OVERRIDES: valid },
      });
      const publicHtml = await unauthorized.text();
      assert.ok(!publicHtml.includes(apiUrl));

      const invalid = await fetch(url, {
        headers: {
          DEBUG_TOKEN: debugToken,
          ENV_OVERRIDES: JSON.stringify({
            CLIENT_API_URL: 'https://other.example.test',
          }),
        },
      });
      assert.equal(invalid.headers.get('X-Cache-Render-Status'), 'HIT');
      assert.doesNotMatch(await invalid.text(), /other\.example\.test/u);

      const preview = await fetch(url, {
        headers: { DEBUG_TOKEN: debugToken, ENV_OVERRIDES: valid },
      });
      assert.equal(preview.headers.get('X-Cache-Render-Status'), 'OFF');
      const previewHtml = await preview.text();
      assert.equal(readClientContext(previewHtml).env.CLIENT_API_URL, apiUrl);
      const ordinary = await fetch(url);
      assert.ok(
        readClientContext(await ordinary.text()).env.CLIENT_API_URL ===
          env.CLIENT_API_URL,
      );
    });
  });

  await suite('Error diagnostics', async () => {
    await test('production serves the public page even with a valid token', async () => {
      const response = await fetch(
        `${origin}/en/error?api_key=private-query&tab=%3Cscript%3E`,
        {
          headers: {
            Authorization: 'Bearer test-credential',
            Cookie: `DEBUG_TOKEN=${debugToken}; session=private-cookie`,
            'X-Api-Key': 'private-header',
          },
        },
      );
      assert.equal(response.status, 500);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      const html = await response.text();
      assert.match(html, /<span>500<\/span>/u);
      assert.match(html, /src="data:image\/svg\+xml;base64,PHN2Zy/u);
      assert.match(html, /We couldn’t load this page/u);
      assert.doesNotMatch(
        html,
        /Render failed|<pre|<script|<link|<textarea|REDIS_HOST|UPSTREAM_FAILURE|private-query|private-cookie|private-header|test-credential|Request ID/u,
      );
      assert.ok(!html.includes(password) && !html.includes(debugToken));
    });

    await test('the error log carries everything known about the request', async () => {
      const response = await fetch(`${origin}/en/error?tab=preview`, {
        headers: { 'X-Api-Key': 'private-header', 'X-Custom': 'trace-header' },
      });
      await response.text();
      const [log] = errorLogs;
      assert.ok(log);
      assert.match(log.message, /^Render failed <script> /u);
      const { diagnostics } = log;
      assert.equal(diagnostics.request.headers['x-custom'], 'trace-header');
      assert.equal(diagnostics.request.trace.index, '123n');
      assert.equal(diagnostics.error.cause.code, 'UPSTREAM_FAILURE');
      assert.equal(diagnostics.context?.isRenderCacheEnabled, true);
      assert.equal(diagnostics.env.REDIS_PASSWORD, password);
      assert.equal(diagnostics.response.req.res, '[Reference: $]');

      const redacted = redactLog(JSON.stringify(diagnostics));
      assert.match(redacted, /trace-header/u);
      for (const secret of [
        password,
        debugToken,
        'private-header',
        'private-upstream',
      ]) {
        assert.ok(!redacted.includes(secret));
      }
    });

    await test('the development page needs development and the debug flag', async () => {
      env.DEVELOPMENT_DEBUG = true;
      try {
        const production = await fetch(`${origin}/en/error?tab=preview`);
        assert.doesNotMatch(await production.text(), /Render failed/u);

        env.IS_PROD = false;
        const response = await fetch(`${origin}/en/error?tab=preview`);
        const html = await response.text();
        assert.equal(response.status, 500);
        assert.match(html, /<h1>💥<\/h1>/u);
        assert.match(html, /<summary>Stack<\/summary>/u);
        assert.match(html, /<code class="language-json">/u);
        assert.match(html, /dark\.min\.css|highlight\.min\.js/u);
        assert.match(html, /&quot;tab&quot;: &quot;preview&quot;/u);
        assert.match(html, /isRenderCacheEnabled/u);
        assert.ok(html.includes(password) && html.includes(debugToken));
        assert.doesNotMatch(html, /\[Redacted\]/u);
      } finally {
        env.IS_PROD = true;
        env.DEVELOPMENT_DEBUG = false;
      }
    });
  });

  await suite('SSR cache', async () => {
    await test('a Vue failure returns 500 and never publishes partial HTML', async (context) => {
      installTestRoutes(context, [
        {
          component: {
            render: () => 'partial page',
            setup() {
              throw new Error('Component setup failed');
            },
          },
          path: '/',
        },
      ]);
      const debug = await fetch(`${origin}/en/`, {
        headers: { DEBUG_TOKEN: debugToken },
      });
      assert.equal(debug.status, 500);
      assert.doesNotMatch(await debug.text(), /Component setup failed/u);
      const ordinary = await fetch(`${origin}/en/`);
      assert.equal(ordinary.status, 500);
      assert.doesNotMatch(
        await ordinary.text(),
        /partial page|Component setup failed/u,
      );
      assert.equal(cache.size, 0);
    });

    await test('a matched 404 releases the render reservation', async () => {
      const response = await fetch(`${origin}/en/missing`);
      assert.equal(response.status, 404);
      await response.text();
      assert.equal(cache.size, 0);
    });

    await test('a reservation returned after the SSR deadline is released', async (context) => {
      const { signal } = new AbortController();
      const reserved = await cacheService.readRender('late', false, signal);
      assert.ok(reserved.reservation);
      const pending = Promise.withResolvers<typeof reserved>();
      context.mock.method(cacheService, 'readRender', () => pending.promise);
      const budgetMs = env.SSR_RESPONSE_BUDGET_MS;
      env.SSR_RESPONSE_BUDGET_MS = 50;
      try {
        const response = await fetch(`${origin}/en/`);
        assert.equal(response.status, 500);
        await response.text();
        assert.equal(cache.size, 1);
      } finally {
        env.SSR_RESPONSE_BUDGET_MS = budgetMs;
        pending.resolve(reserved);
      }
      await context.waitFor(() => assert.equal(cache.size, 0));
    });

    await test('a late worker cannot remove or overwrite a newer reservation', async () => {
      const first = await cacheService.criticalCss.reserve('page');
      cache.clear();
      const second = await cacheService.criticalCss.reserve('page');
      assert.ok(first && second);
      assert.equal(await first.release(), false);
      assert.equal(await first.save('stale'), false);
      assert.equal(await second.save('fresh'), true);
      const { content } = await cacheService.criticalCss.read('page');
      assert.equal(content, 'fresh');
    });

    await test('critical CSS varies with markup and stylesheets', () => {
      const key = getCriticalCssKey('<main/>', ['main.css']);
      assert.notEqual(
        key,
        getCriticalCssKey('<main class="error"/>', ['main.css']),
      );
      assert.notEqual(key, getCriticalCssKey('<main/>', ['other.css']));
    });

    await test('concurrent requests can reuse the winning render', async () => {
      const { signal } = new AbortController();
      const first = await cacheService.readRender('public', false, signal);
      assert.ok(first.reservation);
      const next = cacheService.readRender('public', false, signal);
      await first.reservation.save('html');
      assert.deepEqual(await next, { content: 'html' });
    });
  });
} finally {
  await closeServer();
}
