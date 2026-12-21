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

`api` is the app's [Axios client](../src/app/services/api.service.ts). It logs request endpoints and applies the SSR or browser navigation signal automatically. An individual request may pass its own `AbortSignal` in the Axios config. Either signal can cancel it. Keep endpoints free of secrets.

The browser cancels superseded transitions. Active requests survive failed transitions and query-only changes without refetch. A successful departure or replacement fetch cancels the old scope. Guard against stale writes in actions that start multiple overlapping requests.
