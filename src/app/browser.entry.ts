import { createHead } from '@unhead/vue/client';
import { pino } from 'pino';
import { createWebHistory } from 'vue-router';

import type { InitialState } from './create-app';

import { createApp } from './create-app';
import { installRoutePrefetch } from './router';
import { createVersionService } from './services';
import { checkIsReplacedRequest } from './services/api.service';
import './styles/main.css';

declare global {
  var INITIAL_STATE: InitialState;
}

async function startClient() {
  const initialState = globalThis.INITIAL_STATE;
  const { baseUrl, env, url } = initialState.context;
  // Remove server-only controls before the router reads the browser location.
  const queryStart = url.indexOf('?');
  const search = queryStart === -1 ? '' : url.slice(queryStart);
  if (location.search !== search) {
    history.replaceState(
      history.state,
      '',
      location.pathname + search + location.hash,
    );
  }
  const logger = pino({ browser: { asObject: true } });
  const { app, router, services, useStore } = createApp({
    head: createHead(),
    history: createWebHistory(baseUrl),
    initialState,
    logger,
  });

  app.config.errorHandler = (error, _, info) => {
    if (checkIsReplacedRequest(error)) return;
    services.logger.error(error, info);
    if (!import.meta.webpackHot) return;

    setTimeout(
      () =>
        dispatchEvent(
          new ErrorEvent('error', {
            error,
            message: Error.isError(error) ? error.message : String(error),
          }),
        ),
      0,
    );
  };
  await router.isReady();
  installRoutePrefetch(router, logger, useStore);
  app.mount('#app');

  if (!env.CLIENT_LIVE_RELOAD_PATH) {
    const versionService = createVersionService(initialState.context, logger);
    versionService.start();
    app.onUnmount(versionService.stop);
    import.meta.webpackHot?.dispose(versionService.stop);
  }
}

try {
  await startClient();
} catch (error) {
  dispatchEvent(new ErrorEvent('error', { error }));
}
