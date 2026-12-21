import type { Logger } from 'pino';

import { create as createAxios } from 'axios';

export function createApi(
  apiUrl: string,
  logger: Logger,
  ssrAbortSignal?: AbortSignal,
) {
  const api = createAxios({ baseURL: apiUrl });

  // Capture the current scope before another navigation can change it.
  api.interceptors.request.use(
    (config) => {
      const scope = ssrAbortSignal ?? api.defaults.signal;
      if (scope instanceof AbortSignal) {
        config.signal =
          config.signal instanceof AbortSignal && config.signal !== scope
            ? AbortSignal.any([scope, config.signal])
            : scope;
      }
      logger.info({ endpoint: config.url, source: 'http' }, 'API request');
      return config;
    },
    undefined,
    { synchronous: true },
  );
  return api;
}
