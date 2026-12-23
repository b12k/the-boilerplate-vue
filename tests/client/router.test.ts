import { routes } from '@app/router/routes';
import { expect, test } from '@rstest/core';
import { createMemoryHistory, createRouter } from 'vue-router';

test('an unknown URL opens the 404 page', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes });

  await router.push('/missing');

  expect(router.currentRoute.value.name).toBe('notFound');
  expect(router.currentRoute.value.meta.responseCode).toBe(404);
});
