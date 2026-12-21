import type { App } from 'vue';
import type { RouterHistory } from 'vue-router';

import { createRouter } from 'vue-router';
import {
  SCROLL_RESTORATION_CAPTURE_DEFAULT,
  SCROLL_RESTORATION_RESTORE_DEFAULT,
  ScrollRestoration,
} from 'vue-router/experimental';

import { routes } from './routes';

function installRouter(app: App, history: RouterHistory) {
  const router = createRouter({ history, routes });
  app.use(ScrollRestoration, {
    capture: SCROLL_RESTORATION_CAPTURE_DEFAULT,
    restore: SCROLL_RESTORATION_RESTORE_DEFAULT,
    router,
  });
  app.use(router);
  return router;
}

export { installRouter };
export * from './install-route-prefetch';
export * from './prefetch-route';
