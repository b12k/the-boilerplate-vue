import type { ClientContext } from '@server/services';
import type { VueHeadClient } from '@unhead/vue';
import type { StateTree } from 'pinia';
import type { Logger } from 'pino';
import type { RouterHistory } from 'vue-router';

import { createPinia } from 'pinia';
import { createSSRApp } from 'vue';

import App from './app.vue';
import { installRouter } from './router';
import { createServices, servicesKey } from './services';
import { createUseStore, initialContextKey } from './store';

interface CreateAppConfig {
  head: VueHeadClient;
  history: RouterHistory;
  initialState: InitialState;
  logger: Logger;
  ssrAbortSignal?: AbortSignal;
}

type InitialState = Record<string, StateTree> & { context: ClientContext };

function createApp({
  head,
  history,
  initialState,
  logger,
  ssrAbortSignal,
}: CreateAppConfig) {
  const app = createSSRApp(App);
  app.provide(initialContextKey, initialState.context);
  const pinia = createPinia();
  const useStore = createUseStore(pinia);
  const services = createServices(initialState.context, logger, ssrAbortSignal);
  pinia.use(() => ({ $services: services }));
  app.provide(servicesKey, services);
  app.use(pinia).use(head);
  pinia.state.value = initialState;
  const router = installRouter(app, history);

  return {
    app,
    head,
    pinia,
    router,
    services,
    useStore,
  };
}

export { createApp, type InitialState };
