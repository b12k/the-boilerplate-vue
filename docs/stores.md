# Add a Pinia store

Create `src/app/store/stores/article.store.ts`:

```ts
import { defineStore } from 'pinia';

import { enableStoreHmr } from '../utils';

export const article = enableStoreHmr(
  defineStore('article', {
    actions: {
      async fetchArticle(id: string) {
        const { data } = await this.$services.api.get<{ title: string }>(
          `/articles/${encodeURIComponent(id)}`,
        );
        this.title = data.title;
      },
    },
    state: () => ({ title: '' }),
  }),
  import.meta.webpackHot,
);
```

Import it in [stores/index.ts](../src/app/store/stores/index.ts) and include it in the registry:

```ts
import { article } from './article.store';
import { context } from './context.store';

export const stores = { article, context };
```

`useStore('article')` in setup and `getStore('article')` in [page hooks](routing.md) infer the store type. Define one store per file for hot updates. Keep state JSON-serializable: `undefined` fields disappear during hydration, and circular references cannot be serialized.
