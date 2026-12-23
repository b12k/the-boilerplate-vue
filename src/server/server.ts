import compression from '@nitedani/shrink-ray-current';
import cookieParser from 'cookie-parser';
import express, { static as serveStatic } from 'express';
import { once } from 'node:events';
import nunjucks from 'nunjucks';

import { checkIsDevelopmentDebug, env } from './env';
import { installGracefulShutdown } from './graceful-shutdown';
import {
  cacheControlMiddleware,
  contextMiddleware,
  errorMiddleware,
  healthMiddleware,
  helmetMiddleware,
  htmlSecurityMiddleware,
  languageMiddleware,
  readinessMiddleware,
  setStaticCacheHeaders,
  sourceMapsMiddleware,
  ssrMiddleware,
} from './middleware';
import { cacheService, loggerService } from './services';
import {
  acceptedLanguages,
  getLanguage,
  liveReload,
  printDevelopmentBanner,
  serverState,
} from './utils';

const METHOD_NOT_ALLOWED_STATUS = 405;
const ssrPaths = acceptedLanguages.map((lang) => `/${lang}{/*ssrPath}`);

async function startServer() {
  if (env.CACHE && (env.CACHE_RENDER || env.CACHE_CRITICAL_CSS)) {
    cacheService.initialize();
  }

  const app = express();

  nunjucks
    .configure(env.VIEWS_PATH, {
      autoescape: true,
      express: app,
    })
    .addGlobal('liveReloadPath', env.CLIENT_LIVE_RELOAD_PATH);

  app
    .disable('x-powered-by')
    .set('view engine', 'njk')
    .set('etag', false)
    .use(loggerService)
    .use(cacheControlMiddleware)
    .use(helmetMiddleware)
    .use(liveReload)
    .use(cookieParser())
    .use(compression())
    .get('/favicon.ico', (_request, response) =>
      response
        .setHeader('Cache-Control', 'no-cache')
        .sendFile(env.FAVICON_PATH, { cacheControl: false }),
    )
    .all('/favicon.ico', (request, response) =>
      response
        .setHeader('Allow', 'GET, HEAD, OPTIONS')
        .status(request.method === 'OPTIONS' ? 200 : METHOD_NOT_ALLOWED_STATUS)
        .end(),
    )
    .get('/health', healthMiddleware)
    .use(readinessMiddleware)
    .use(
      '/public',
      sourceMapsMiddleware,
      serveStatic(env.PUBLIC_PATH, {
        cacheControl: false,
        etag: false,
        setHeaders: setStaticCacheHeaders,
      }),
    )
    .use(htmlSecurityMiddleware)
    .use('/{:lang}', languageMiddleware, contextMiddleware)
    .get(ssrPaths, ssrMiddleware)
    .all(ssrPaths, (_request, response) =>
      response
        .setHeader('Allow', 'GET, HEAD')
        .sendStatus(METHOD_NOT_ALLOWED_STATUS),
    )
    .use('/{*splat}', (request, response) =>
      response.status(404).render('404', {
        lang: getLanguage(request),
      }),
    )
    .use(errorMiddleware);

  const server = checkIsDevelopmentDebug()
    ? app.listen(env.PORT, '127.0.0.1')
    : app.listen(env.PORT);
  installGracefulShutdown(server);
  await once(server, 'listening');
  if (serverState.status === 'DRAINING') return;
  serverState.status = 'OK';
  if (!env.IS_PROD) printDevelopmentBanner(env.PORT);
}

try {
  await startServer();
} catch (error) {
  loggerService.logger.fatal(error);
  // oxlint-disable-next-line node/no-process-exit -- Redis may already be connected.
  process.exit(1);
}
