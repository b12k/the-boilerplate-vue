import type { Services } from '@app/services';
import type { useStore as useAppStore } from '@app/store';
import type { RouteLocationNormalized, Router } from 'vue-router';

import { prefetchRoute } from './prefetch-route';

interface Navigation {
  controller: AbortController;
  shouldReplaceRequests: boolean;
  to: RouteLocationNormalized;
}

export function installRoutePrefetch(
  router: Router,
  { api, logger }: Services,
  useStore: typeof useAppStore,
) {
  let active = new AbortController();
  // oxlint-disable-next-line init-declarations -- There is no pending navigation at startup.
  let pending: Navigation | undefined;
  api.defaults.signal = active.signal;

  router.beforeEach(async (to, from) => {
    pending?.controller.abort();
    const navigation: Navigation = {
      controller: new AbortController(),
      shouldReplaceRequests: false,
      to,
    };
    pending = navigation;
    const { signal } = navigation.controller;
    api.defaults.signal = signal;
    try {
      navigation.shouldReplaceRequests = await prefetchRoute(
        to,
        { isSsr: false, logger, signal, useStore },
        from,
      );
      return true;
    } catch (error) {
      if (signal.aborted) return true;
      logger.error(error);
      return false;
    }
  });

  function finishNavigation(
    to: RouteLocationNormalized,
    hasSucceeded: boolean,
  ) {
    if (pending?.to !== to) return;
    if (hasSucceeded && pending.shouldReplaceRequests) {
      active.abort();
      active = pending.controller;
    } else {
      pending.controller.abort();
    }
    pending = undefined;
    api.defaults.signal = active.signal;
  }

  router.afterEach((to, _, failure) => finishNavigation(to, !failure));
  router.onError((error, to) => {
    finishNavigation(to, false);
    logger.error(error);
  });
}
