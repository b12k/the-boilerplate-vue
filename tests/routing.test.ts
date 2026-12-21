import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cache,
  closeServer,
  debugToken,
  installTestRoutes,
  origin,
  readClientContext,
} from './ssr-fixture';

try {
  await test('language redirects preserve the public query exactly', async () => {
    const search = '?flag&tab=a%20b&tab=c';
    const response = await fetch(
      `${origin}/${search}&DEBUG%5FTOKEN=${debugToken}&ENV_OVERRIDES=invalid`,
      { redirect: 'manual' },
    );
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('Location'), `/en${search}`);
    const page = await fetch(
      `${origin}/en/${search}&REFRESH_RENDER_CACHE=true`,
    );
    assert.equal(readClientContext(await page.text()).url, `/${search}`);
  });

  await test('only source map files require access and private caching', async () => {
    const image = await fetch(`${origin}/public/metro.map.svg`);
    assert.equal(image.status, 200);
    const url = `${origin}/public/app.js%2EmAp`;
    const overrides = JSON.stringify({ SERVE_SOURCE_MAPS: true });
    const denied = await fetch(url, { headers: { ENV_OVERRIDES: overrides } });
    assert.equal(denied.status, 404);
    const allowed = await fetch(url, {
      headers: { DEBUG_TOKEN: debugToken, ENV_OVERRIDES: overrides },
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('Cache-Control'), 'private, no-store');
  });

  await test('redirects require a destination and keep the language and query', async (context) => {
    installTestRoutes(context, [
      { path: '/old', redirect: '/target' },
      { component: {}, path: '/target' },
      { component: {}, meta: { responseCode: 302 }, path: '/invalid' },
      {
        component: {
          fetchData(to) {
            to.meta.responseCode = 302;
          },
        },
        path: '/late',
      },
    ]);
    const redirect = await fetch(`${origin}/en/old?item=2`, {
      redirect: 'manual',
    });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get('Location'), '/en/target?item=2');
    const invalid = await fetch(`${origin}/en/invalid`, { redirect: 'manual' });
    const late = await fetch(`${origin}/en/late`, { redirect: 'manual' });
    assert.equal(invalid.status, 500);
    assert.equal(late.status, 500);
    assert.equal(cache.size, 0);
  });
} finally {
  await closeServer();
}
