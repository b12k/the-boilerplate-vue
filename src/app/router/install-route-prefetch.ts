import type { useStore as useAppStore } from '@app/store';
import type { Logger } from 'pino';
import type { Router } from 'vue-router';

import { prefetchRoute } from './prefetch-route';

export function installRoutePrefetch(
  router: Router,
  logger: Logger,
  useStore: typeof useAppStore,
) {
  let navigation = new AbortController();

  router.beforeEach(async (to, from) => {
    // Skip stale hooks after lazy imports, without cancelling in-flight requests.
    navigation.abort();
    navigation = new AbortController();
    const { signal } = navigation;
    try {
      await prefetchRoute(to, { isSsr: false, logger, signal, useStore }, from);
      return true;
    } catch (error) {
      logger.error(error);
      return false;
    }
  });

  router.onError((error) => logger.error(error));
}
