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

await test('navigation leaves unkeyed requests running through failures and departures', async () => {
  const api = createApi(apiUrl, logger);
  const pending = Promise.withResolvers<string>();
  const completed = Promise.withResolvers<string>();
  const started = Promise.withResolvers<string>();
  api.defaults.adapter = async (config) => {
    started.resolve(config.url ?? '');
    const data = await pending.promise;
    assert.ok(!config.signal?.aborted);
    return { config, data, headers: {}, status: 200, statusText: 'OK' };
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { component: {}, path: '/' },
      {
        component: {
          async fetchData() {
            const { data } = await api.get<string>('/active');
            completed.resolve(data);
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
  installRoutePrefetch(router, logger, useStore);
  await router.push('/active');
  assert.equal(await started.promise, '/active');
  await router.push('/active?tab=other');
  await router.push('/failed');
  assert.equal(router.currentRoute.value.path, '/active');
  await router.push('/');
  pending.resolve('done');
  assert.equal(await completed.promise, 'done');
});

await test('only the latest request owns its cancelKey, across methods and URLs', async () => {
  const api = createApi(apiUrl, logger);
  const other = createApi(apiUrl, logger);
  const pending = Promise.withResolvers<string>();
  const started = Promise.withResolvers<AbortSignal>();
  const signals = new Map<string, AbortSignal>();
  api.defaults.adapter = async (config) => {
    assert.ok(config.url && config.signal instanceof AbortSignal);
    signals.set(config.url, config.signal);
    if (config.url === '/second') started.resolve(config.signal);
    const data = await pending.promise;
    return { config, data, headers: {}, status: 200, statusText: 'OK' };
  };
  other.defaults.adapter = api.defaults.adapter;
  const options = { cancelKey: 'article.fetchArticle' };
  const first = api.get('/first', options);
  const independent = other.get('/other', options);
  const comments = api.get('/comments', { cancelKey: 'article.comments' });
  const second = api.post('/second', {}, options);
  const secondSignal = await started.promise;
  assert.equal(signals.get('/first')?.aborted, true);
  pending.resolve('done');
  await assert.rejects(first, { code: 'ERR_CANCELED' });
  await Promise.all([independent, comments, second]);
  await api.get('/third', options);
  assert.equal(secondSignal.aborted, false);
});

await test('a replaced request is silent and does not block browser navigation', async (context) => {
  const api = createApi(apiUrl, logger);
  const logError = context.mock.method(logger, 'error');
  const options = { cancelKey: 'search' };
  api.defaults.adapter = (config) =>
    Promise.resolve({
      config,
      data: 'ok',
      headers: {},
      status: 200,
      statusText: 'OK',
    });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { component: {}, path: '/' },
      {
        component: {
          async fetchData() {
            await Promise.all([
              api.get('/first', options),
              api.get('/second', options),
            ]);
          },
        },
        path: '/search',
      },
    ],
  });
  await router.push('/');
  installRoutePrefetch(router, logger, useStore);
  await router.push('/search');
  assert.equal(router.currentRoute.value.path, '/search');
  assert.equal(logError.mock.callCount(), 0);
});

await test('SSR waits for the remaining hook after a keyed replacement', async () => {
  const controller = new AbortController();
  const api = createApi(apiUrl, logger, controller.signal);
  const options = { cancelKey: 'search' };
  const started = Promise.withResolvers<string>();
  const pending = Promise.withResolvers<string>();
  api.defaults.adapter = async (config) => {
    if (config.url === '/second') started.resolve(config.url);
    const data = config.url === '/first' ? 'old' : await pending.promise;
    return { config, data, headers: {}, status: 200, statusText: 'OK' };
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        children: [
          {
            component: {
              async fetchData() {
                const { data } = await api.get<string>('/second', options);
                assert.equal(data, 'current');
              },
            },
            path: 'search',
          },
        ],
        component: {
          async fetchData() {
            await api.get('/first', options);
          },
        },
        path: '/',
      },
    ],
  });
  await router.push('/search');
  const prefetch = prefetchRoute(router.currentRoute.value, {
    isSsr: true,
    logger,
    signal: controller.signal,
    useStore,
  });
  assert.equal(await started.promise, '/second');
  pending.resolve('current');
  await prefetch;
});

await test('late cancellation cleanup cannot discard a newer request', async () => {
  const api = createApi(apiUrl, logger);
  const options = { cancelKey: 'search' };
  api.defaults.adapter = (config) => {
    const { signal } = config;
    assert.ok(signal instanceof AbortSignal);
    if (config.url === '/last') {
      return Promise.resolve({
        config,
        data: 'done',
        headers: {},
        status: 200,
        statusText: 'OK',
      });
    }
    const pending = Promise.withResolvers<never>();
    signal.addEventListener(
      'abort',
      () => pending.reject(new Error('Cancelled')),
      { once: true },
    );
    return pending.promise;
  };
  const first = api.get('/first', options);
  const second = api.get('/second', options);
  await assert.rejects(first, { code: 'ERR_CANCELED' });
  const last = api.get('/last', options);
  await assert.rejects(second, { code: 'ERR_CANCELED' });
  await last;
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
  await pending;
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
  await assert.rejects(
    api.get('/', { cancelKey: 'search', signal: local.signal }),
    {
      code: 'ERR_CANCELED',
    },
  );
  assert.equal(local.signal.aborted, false);
});
