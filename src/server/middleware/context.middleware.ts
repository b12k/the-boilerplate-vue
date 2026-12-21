import type { Context } from '@server/services';
import type { NextFunction, Request, Response } from 'express';

import { env } from '@server/env';
import { buildContext } from '@server/services';
import { getDebugEnv, redactText } from '@server/utils';
import { AsyncLocalStorage } from 'node:async_hooks';

const contextStorage = new AsyncLocalStorage<Context>();
function contextMiddleware(
  request: Request,
  _response: Response,
  next: NextFunction,
) {
  contextStorage.run(buildContext(request), next);
}
function getContext() {
  const context = contextStorage.getStore();
  if (context) return context;
  throw new Error('Missing request context');
}

function getDebugDetails(request: Request, error?: Error) {
  const context = contextStorage.getStore();
  return (
    context?.isDebug && {
      env: getDebugEnv({
        ...env,
        ...context.env,
        BUILD_ID: context.buildId,
        CACHE_CRITICAL_CSS: context.isCriticalCssCacheEnabled,
        CACHE_RENDER: context.isRenderCacheEnabled,
        IS_OVERRIDDEN: context.isEnvOverridden,
        SERVE_SOURCE_MAPS: context.canServeSourceMaps,
      }),
      lang: context.lang,
      requestId: redactText(request.requestId),
      route: redactText(`${request.method} ${context.baseUrl}${context.url}`),
      stack: error && redactText(error.stack ?? error.message),
    }
  );
}

export { contextMiddleware, getContext, getDebugDetails };
