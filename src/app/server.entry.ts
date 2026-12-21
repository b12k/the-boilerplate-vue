import type { ClientContext } from '@server/services';
import type { Logger } from 'pino';

import { checkIsRedirectResponseCode } from '@server/utils/check-is-redirect-response-code';
import { createHead } from '@unhead/vue/server';
import { omit } from 'es-toolkit/object';
import { createMemoryHistory } from 'vue-router';
import { renderToString } from 'vue/server-renderer';

import { createApp } from './create-app';
import { prefetchRoute } from './router';
import { execInSsrOrAbort } from './utils';

type Render = typeof render;

type RenderedPage = NonNullable<Awaited<ReturnType<Render>>['page']>;

async function render(
  context: ClientContext,
  logger: Logger,
  ssrAbortSignal: AbortSignal,
) {
  const { app, head, pinia, router, useStore } = createApp({
    head: createHead(),
    history: createMemoryHistory(context.baseUrl),
    initialState: { context },
    logger,
    ssrAbortSignal,
  });
  await execInSsrOrAbort(async () => {
    await router.push(context.url);
    await router.isReady();
  }, ssrAbortSignal);

  const currentRoute = router.currentRoute.value;
  if (currentRoute.redirectedFrom) {
    const status = currentRoute.redirectedFrom.meta.responseCode ?? 302;
    if (!checkIsRedirectResponseCode(status)) {
      throw new Error(`Invalid redirect status: ${status}`);
    }
    return {
      redirect: router.resolve(currentRoute.fullPath).href,
      status,
    };
  }

  await execInSsrOrAbort(
    () =>
      prefetchRoute(currentRoute, {
        isSsr: true,
        logger,
        signal: ssrAbortSignal,
        useStore,
      }),
    ssrAbortSignal,
  );
  const status = currentRoute.meta.responseCode ?? 200;
  if (checkIsRedirectResponseCode(status)) {
    throw new Error(`Redirect status ${status} requires a router redirect`);
  }

  // Vue can finish rendering partial HTML after a component fails.
  // oxlint-disable-next-line init-declarations -- Only populated on the first unhandled component error.
  let renderError: Error | undefined;
  app.config.errorHandler = (error) => {
    renderError ??= Error.isError(error) ? error : new Error(String(error));
  };
  const ssrContext = { modules: new Set<string>() };
  const html = await execInSsrOrAbort(
    () => renderToString(app, ssrContext),
    ssrAbortSignal,
  );
  if (renderError) throw renderError;
  return {
    page: {
      head: head.render(),
      html,
      modules: [...ssrContext.modules],
      // The HTTP response adds its own context, including on cache hits.
      state: omit(pinia.state.value, ['context']),
    },
    status,
  };
}

export { render, type Render, type RenderedPage };
