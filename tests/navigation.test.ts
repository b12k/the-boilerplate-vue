import { installRoutePrefetch } from '@app/router/install-route-prefetch';
import { prefetchRoute } from '@app/router/prefetch-route';
import { createApi } from '@app/services/api.service';
import { useStore } from '@app/store';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pino } from 'pino';
import { createMemoryHistory, createRouter } from 'vue-router';

const logger = pino({ level: 'silent' });
const apiUrl = 'https://api.example.test';

await test('only a successful departure cancels the active page request', async () => {
  const api = createApi(apiUrl, logger);
  const request = Promise.withResolvers<AbortSignal>();
  api.defaults.adapter = ({ signal }) => {
    assert.ok(signal instanceof AbortSignal);
    request.resolve(signal);
    const pending = Promise.withResolvers<never>();
    signal.addEventListener(
      'abort',
      () => pending.reject(new Error('Cancelled')),
      { once: true },
    );
    return pending.promise;
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { component: {}, path: '/' },
      {
        component: {
          async fetchData() {
            await api.get('/active');
          },
        },
        meta: { shouldAwaitPrefetch: false },
        path: '/active',
      },
      {
        component: {
          fetchData() {
            throw new Error('Unavailable');
          },
        },
        path: '/failed',
      },
    ],
  });
  await router.push('/');
  installRoutePrefetch(router, { api, logger }, useStore);
  await router.push('/active');
  const signal = await request.promise;
  await router.push('/active?tab=other');
  signal.throwIfAborted();
  await router.push('/failed');
  assert.equal(router.currentRoute.value.path, '/active');
  assert.equal(signal.aborted, false);
  assert.equal(api.defaults.signal, signal);
  await router.push('/');
  assert.equal(signal.aborted, true);
});

await test('SSR waits for prefetch even when the browser can continue', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        component: {
          fetchData: () => Promise.reject(new Error('Unavailable')),
        },
        meta: { shouldAwaitPrefetch: false },
        path: '/',
      },
    ],
  });
  await router.push('/');
  const { signal } = new AbortController();
  await assert.rejects(
    prefetchRoute(router.currentRoute.value, {
      isSsr: true,
      logger,
      signal,
      useStore,
    }),
    /Unavailable/u,
  );
});

await test('a cancelled lazy import cannot start a page hook', async () => {
  const controller = new AbortController();
  const lazy = Promise.withResolvers<{ fetchData: () => void }>();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ component: () => lazy.promise, path: '/' }],
  });
  const pending = prefetchRoute(
    { ...router.resolve('/'), name: 'lazy' },
    { isSsr: false, logger, signal: controller.signal, useStore },
  );
  controller.abort();
  lazy.resolve({ fetchData: () => assert.fail('stale hook') });
  assert.equal(await pending, false);
});

await test('an explicit request signal cannot override the SSR deadline', async () => {
  const controller = new AbortController();
  const api = createApi(apiUrl, logger, controller.signal);
  const local = new AbortController();
  api.defaults.adapter = ({ signal }) => {
    controller.abort();
    assert.ok(signal?.aborted);
    return Promise.reject(new Error('Cancelled'));
  };
  await assert.rejects(api.get('/', { signal: local.signal }), {
    code: 'ERR_CANCELED',
  });
  assert.equal(local.signal.aborted, false);
});
