# Routes and page hooks

Register a lazy route before the catch-all in [routes.ts](../src/app/router/routes.ts). Express already handles the language prefix, so `/en/articles/1` maps to:

```ts
{
  component: () => import('@app/pages/page-article.vue'),
  name: 'article',
  path: '/articles/:id',
}
```

Register the [article store](stores.md), then create `src/app/pages/page-article.vue`:

```vue
<script setup lang="ts">
  import { useStore } from '@app/store';
  import { useHead } from '@unhead/vue';

  defineOptions({
    async fetchData(to, getStore) {
      await getStore('article').fetchArticle(String(to.params['id']));
    },
    shouldRefetch: true,
  });

  const article = useStore('article');
  useHead({ title: () => article.title });
</script>

<template>
  <main>{{ article.title }}</main>
</template>
```

- `getStore` is bound to the app performing the navigation. Use it inside `fetchData`, including after an `await`.
- The router skips hooks for a superseded lazy route. Requests already started by a store keep running when you navigate away. Use [cancelKey](services.md#replace-a-pending-request) to replace a pending request in a store action.
- `shouldRefetch` repeats the hook when the component stays mounted, for example when the ID changes.
- Browser navigation waits for `fetchData` by default. Set `meta: { shouldAwaitPrefetch: false }` on a route to continue while requests run. Render loading and error states for this mode. SSR always waits.
- Set `to.meta.responseCode = 404` for a missing record or `503` for a temporary outage. Unhandled failures go through the server error handler or cancel client navigation. Configure [render cache keys](caching.md) on the server.
- For a redirect, use a route record such as `{ path: '/old', redirect: '/new' }`. SSR defaults to `302` and uses the resolved destination with the language prefix. A redirect status without a destination raises an error.

Use `<RouterLink to="/">Home</RouterLink>` for navigation within the current language. Use a document link such as `<a href="/de/">Deutsch</a>` to switch languages. The root redirect keeps public query parameters. The browser starts from the current address, including the fragment.
