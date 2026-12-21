import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { suite, test } from 'node:test';

import {
  assertIsDebugResponseSafe,
  cache,
  cacheService,
  closeServer,
  debugToken,
  env,
  getCriticalCssKey,
  installTestRoutes,
  origin,
  password,
  readClientContext,
} from './ssr-fixture';

try {
  await suite('SSR diagnostics', async () => {
    await test('a cache hit only includes the current public context', async () => {
      const first = await fetch(
        `${origin}/en/?tab=private-first&DEBUG_TOKEN=${debugToken}`,
      );
      const debugHtml = await first.text();
      assert.equal(first.status, 200);
      assertIsDebugResponseSafe(debugHtml);
      assert.doesNotMatch(debugHtml, /\[Redacted\]/u);
      const context = readClientContext(debugHtml);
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
      assert.match(await debug.text(), /CACHE_RENDER<\/th><td>false/u);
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

    await test('production restricts error details and redacts request secrets', async () => {
      const url = `${origin}/en/error?api_key=private-query&tab=%3Cscript%3E`;
      const response = await fetch(url, {
        headers: {
          'Accept-Language': 'de-CH',
          Authorization: 'Bearer test-credential',
          Cookie: `DEBUG_TOKEN=${debugToken}; session=private-cookie`,
          'X-Custom': 'private-header',
        },
      });
      assert.equal(response.status, 500);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      const html = await response.text();
      const requestId = response.headers.get('X-Request-ID');
      assert.ok(requestId && html.includes(requestId));
      assert.match(html, /Error: Render failed &lt;script&gt;.*\n\s+at /u);
      assert.match(html, /&quot;tab&quot;: &quot;&lt;script&gt;&quot;/u);
      assert.match(html, /accept-language.*de-CH/u);
      assertIsDebugResponseSafe(html);
      assert.doesNotMatch(
        html,
        /test-credential|private-query|private-cookie|private-header|<script|INITIAL_STATE/u,
      );
      const ordinary = await fetch(url, {
        headers: { DEBUG_TOKEN: randomUUID() },
      });
      assert.equal(ordinary.status, 500);
      assert.doesNotMatch(
        await ordinary.text(),
        /Render failed|server-info|<pre|REDIS_HOST|SSR context|HTTP request/u,
      );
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
      assert.match(previewHtml, /CACHE_RENDER<\/th><td>false/u);
      const ordinary = await fetch(url);
      assert.ok(
        readClientContext(await ordinary.text()).env.CLIENT_API_URL ===
          env.CLIENT_API_URL,
      );
    });
  });

  await test('development shows SSR error details without a token', async () => {
    const previous = env.DEBUG;
    env.DEBUG = true;
    try {
      const response = await fetch(`${origin}/en/error?tab=preview`);
      const html = await response.text();
      assert.equal(response.status, 500);
      assert.match(html, /<h1>Render failed &lt;script&gt;/u);
      assert.match(html, /SSR context.*isRenderCacheEnabled/su);
      assert.match(html, /&quot;tab&quot;: &quot;preview&quot;/u);
      assert.match(html, /HTTP request.*httpVersion/su);
      assertIsDebugResponseSafe(html);
    } finally {
      env.DEBUG = previous;
    }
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
      assert.match(await debug.text(), /Component setup failed/u);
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
      assert.equal(await first.save('stale'), false);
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
