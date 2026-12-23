import type { Logger } from 'pino';

import { create as createAxios, getAdapter, isCancel } from 'axios';

declare module 'axios' {
  interface AxiosRequestConfig {
    cancelKey?: string;
  }
}

const replacedRequest = Symbol('Replaced request');

function checkIsReplacedRequest(error: unknown) {
  if (!isCancel(error)) return false;
  const signal = error.config?.signal;
  return signal instanceof AbortSignal && signal.reason === replacedRequest;
}

function createApi(
  apiUrl: string,
  logger: Logger,
  ssrAbortSignal?: AbortSignal,
) {
  const api = createAxios({ baseURL: apiUrl });
  const pendingByKey = new Map<string, AbortController>();

  api.interceptors.request.use((config) => {
    if (ssrAbortSignal) {
      config.signal =
        config.signal instanceof AbortSignal
          ? AbortSignal.any([ssrAbortSignal, config.signal])
          : ssrAbortSignal;
    }
    logger.info({ endpoint: config.url, source: 'http' }, 'API request');
    const { cancelKey } = config;
    if (!cancelKey) return config;

    // Scope cleanup to dispatch, even when an adapter throws without a config.
    const adapter = getAdapter(config.adapter, config);
    config.adapter = async (request) => {
      request.adapter = adapter;
      const controller = new AbortController();
      request.signal =
        request.signal instanceof AbortSignal
          ? AbortSignal.any([controller.signal, request.signal])
          : controller.signal;
      pendingByKey.get(cancelKey)?.abort(replacedRequest);
      pendingByKey.set(cancelKey, controller);
      try {
        return await adapter(request);
      } finally {
        if (pendingByKey.get(cancelKey) === controller) {
          pendingByKey.delete(cancelKey);
        }
      }
    };
    return config;
  });
  return api;
}

export { checkIsReplacedRequest, createApi };
