# Services with and without stores

[createServices](../src/app/services/service-creators.ts) creates one set of services per Vue app. Add new services to its returned object.

[createApp](../src/app/create-app.ts) registers `pinia.use(() => ({ $services: services }))` before creating stores. Each store in that app gets the same object. [Store actions](stores.md) can call `this.$services.api` and `this.$services.logger`. Services stay outside the serialized state, and each SSR request gets its own instances.

In a component, inject the same services by their typed key:

```ts
import { servicesKey } from '@app/services';
import { inject } from 'vue';

const services = inject(servicesKey);
if (!services) throw new Error('Services provider is missing');
const { api } = services;

async function submitFeedback(message: string) {
  await api.post('/feedback', { message });
}
```

Use this in setup and call `submitFeedback` from a form handler. The app provides `servicesKey` during startup. Supply it explicitly when mounting isolated components in tests. The former string injection key and Vue global `$services` have been removed.

`api` is the app's [Axios client](../src/app/services/api.service.ts). It logs request endpoints, so keep them free of secrets. The SSR deadline, a disconnected SSR client or an explicit request `AbortSignal` can cancel a request.

## Replace a pending request

Browser navigation leaves HTTP requests running. By default, even identical requests run independently. To replace an earlier request, pass the same non-empty `cancelKey` to both calls. Use the store and action name when only the latest result matters:

```ts
async fetchArticle(id: string) {
  const { data } = await this.$services.api.get<{ title: string }>(
    `/articles/${encodeURIComponent(id)}`,
    { cancelKey: 'article.fetchArticle' },
  );
  this.title = data.title;
}
```

Keys are local to one API client and apply across URLs and HTTP methods. Leave the key out for independent operations such as loading multiple pages or posting comments. Cancelling a request cannot undo a write the server already received.

The replaced promise rejects with `ERR_CANCELED`. Route prefetch and the browser's Vue error handler ignore cancellations caused by `cancelKey`. In a store that catches errors, check `isCancel(error)` from Axios before showing a failure. The store owns updates to page state, including any checks needed after additional asynchronous work.
