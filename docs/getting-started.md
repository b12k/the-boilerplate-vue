# Replace the landing page

Follow the [local setup](../README.md#start-in-minutes). Replace the entire contents of [page-home.vue](../src/app/pages/page-home.vue), including the illustration, links and styles:

```vue
<script setup lang="ts">
  import { useHead } from '@unhead/vue';

  useHead({ title: 'My app' });
</script>

<template>
  <main class="mx-auto max-w-4xl p-8">
    <h1>My app</h1>
  </main>
</template>
```

Save and open `/en/`. View the HTML source to see the server-rendered heading. Open `/en/missing` to exercise the 404 and return link.

The starter issues no application API requests. When you connect your backend, set `CLIENT_API_URL` in `.env` to a public HTTP(S) base URL reachable from both the server and the browser. The built-in version check uses `/health` on the app origin.

With `CACHE=true`, the default cache rule shares the home page across visitors with the same language and device type. Before adding private content, remove its rule from [idempotency.config.ts](../src/server/idempotency.config.ts).
