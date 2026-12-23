import Page404 from '@app/pages/page-404.vue';
import { routes } from '@app/router/routes';
import { expect, test } from '@rstest/core';
import { createHead } from '@unhead/vue/server';
import { createSSRApp } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { renderToString } from 'vue/server-renderer';

test('the 404 page links back home in the current language', async () => {
  const router = createRouter({ history: createMemoryHistory('/de'), routes });
  const app = createSSRApp(Page404).use(createHead()).use(router);

  const html = await renderToString(app);

  expect(html).toContain('Page not found');
  expect(html).toContain('href="/de/"');
});
