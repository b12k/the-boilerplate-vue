import type { useStore as useAppStore } from '@app/store';
import type { Logger } from 'pino';
import type {
  RouteLocationNormalized,
  RouteLocationNormalizedLoaded,
} from 'vue-router';

import { checkIsReplacedRequest } from '@app/services/api.service';
import { getMatchedComponents } from '@b12k/vue3-router-gmc';

interface RoutePrefetchConfig {
  isSsr: boolean;
  logger: Logger;
  signal: AbortSignal;
  useStore: typeof useAppStore;
}

export async function prefetchRoute(
  to: RouteLocationNormalized,
  { isSsr, logger, signal, useStore }: RoutePrefetchConfig,
  from?: RouteLocationNormalizedLoaded,
) {
  const { entering, staying } = await getMatchedComponents(to, from);
  if (signal.aborted) return;

  const hooks = [
    ...entering,
    ...staying.filter(({ shouldRefetch }) => shouldRefetch),
  ]
    .map(({ fetchData }) => fetchData)
    .filter((hook) => hook !== undefined);
  if (hooks.length === 0) return;

  const prefetchPromise = Promise.all(
    hooks.map(async (fetchData) => {
      try {
        signal.throwIfAborted();
        await fetchData(to, useStore);
      } catch (error) {
        if (!signal.aborted && !checkIsReplacedRequest(error)) throw error;
      }
    }),
  );

  if (isSsr || to.meta.shouldAwaitPrefetch !== false) {
    await prefetchPromise;
  } else {
    // Observe background failures without making navigation wait for them.
    prefetchPromise.catch((error: unknown) => logger.error(error));
  }
}
