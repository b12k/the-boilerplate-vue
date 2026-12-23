import type { RenderedPage } from '@app/server.entry';
import type { CacheReservation, ClientManifest } from '@server/services';
import type { Request, Response } from 'express';

import { env } from '@server/env';
import {
  cacheService,
  computeIdempotencyKey,
  generateCriticalCss,
  getClientContext,
  getCriticalCssKey,
  getPageAssets,
  loadSsrAssets,
  productionAssets,
} from '@server/services';
import {
  createSsrResponseBudget,
  normalizeError,
  parseJson,
} from '@server/utils';
import nunjucks from 'nunjucks';

import { getContext } from './context.middleware';

async function cacheCriticalCss({
  cachedCss,
  cacheKey,
  cssFiles,
  renderedHtml,
}: {
  cachedCss?: string | undefined;
  cacheKey: string;
  cssFiles: Array<string>;
  renderedHtml: string;
}) {
  const reservation = await cacheService.criticalCss.reserve(
    cacheKey,
    cachedCss,
  );
  if (!reservation) return;

  try {
    const criticalCss = await generateCriticalCss(renderedHtml, cssFiles);
    await reservation.save(criticalCss);
  } catch (error) {
    await reservation.release();
    throw error;
  }
}

async function preparePage(
  request: Request,
  manifest: ClientManifest,
  { head, html, modules, state }: RenderedPage,
) {
  const context = getContext();
  const pageAssets = getPageAssets(manifest, modules);
  const criticalCssCacheKey =
    context.isCriticalCssCacheEnabled &&
    pageAssets.css.length > 0 &&
    Buffer.byteLength(html) <= env.CACHE_CRITICAL_CSS_MAX_HTML_BYTES
      ? getCriticalCssKey(html, pageAssets.css)
      : undefined;
  const cachedCss = criticalCssCacheKey
    ? await cacheService.criticalCss.read(criticalCssCacheKey)
    : undefined;
  const responseHtml = nunjucks.render('index.njk', {
    criticalCss: cachedCss?.content,
    head,
    html,
    nonce: request.nonce,
    pageAssets,
    state: JSON.stringify({
      ...state,
      context: getClientContext(context),
    }).replaceAll('<', String.raw`\u003C`),
  });
  return { cachedCss, criticalCssCacheKey, html, pageAssets, responseHtml };
}

function setCacheHeaders(
  response: Response,
  cacheType: 'Critical-Css' | 'Render',
  cacheKey: false | string | undefined,
  isCacheHit: boolean,
) {
  if (cacheKey === undefined) {
    response
      .setHeader(`X-Cache-${cacheType}`, 'off')
      .setHeader(`X-Cache-${cacheType}-Status`, 'OFF');
    return;
  }
  const cacheStatus = cacheKey ? 'MISS' : 'BYPASS';
  response.setHeader(
    `X-Cache-${cacheType}-Status`,
    isCacheHit ? 'HIT' : cacheStatus,
  );
  if (isCacheHit && cacheKey) {
    response.setHeader(`X-Cache-${cacheType}`, cacheKey);
  }
}

export async function ssrMiddleware(request: Request, response: Response) {
  const ssrAbortController = new AbortController();
  const ssrResponseBudget = createSsrResponseBudget(
    env.SSR_RESPONSE_BUDGET_MS,
    ssrAbortController.signal,
  );
  const responseStartedAtMs = Date.now();
  const context = getContext();
  const renderCacheKey = context.isRenderCacheEnabled
    ? computeIdempotencyKey(context)
    : undefined;
  // oxlint-disable-next-line init-declarations -- A cache miss may acquire ownership asynchronously.
  let reservation: CacheReservation | undefined;

  function handleClientDisconnect() {
    if (!response.writableFinished) {
      ssrAbortController.abort(new Error('SSR client disconnected'));
    }
  }

  response.once('close', handleClientDisconnect);
  if (response.destroyed) handleClientDisconnect();

  function discardRenderPending() {
    if (!reservation) return;
    // Pending cleanup must not delay the timeout response.
    reservation.release().catch((error: unknown) => {
      request.log.error(error, 'Failed to delete SSR render pending');
    });
    reservation = undefined;
  }

  try {
    const preparedResponse = await ssrResponseBudget.waitFor(async () => {
      try {
        const { manifest, render } =
          productionAssets ?? (await loadSsrAssets());
        ssrResponseBudget.assertIsWithinBudget();
        const cached = renderCacheKey
          ? await cacheService.readRender(
              renderCacheKey,
              context.shouldRefreshRenderCache,
              ssrAbortController.signal,
            )
          : undefined;
        reservation = cached?.reservation;
        ssrResponseBudget.assertIsWithinBudget();
        const result = cached?.content
          ? { page: parseJson<RenderedPage>(cached.content), status: 200 }
          : await render(
              getClientContext(context),
              request.log,
              ssrAbortController.signal,
            );
        ssrResponseBudget.assertIsWithinBudget();
        const { page, status } = result;
        if (status !== 200) discardRenderPending();
        if (!page) {
          response
            .setHeader('X-Response-Time', Date.now() - responseStartedAtMs)
            .redirect(status, result.redirect);
          return false;
        }
        const preparedPage = await preparePage(request, manifest, page);
        ssrResponseBudget.assertIsWithinBudget();
        return {
          ...preparedPage,
          cacheWrite: reservation && {
            content: JSON.stringify(page),
            save: reservation.save,
          },
          isRenderCached: Boolean(cached?.content),
          status,
        };
      } catch (error) {
        // Remove pending even if SET NX succeeds after timeout or client disconnect.
        discardRenderPending();
        throw error;
      }
    });
    if (!preparedResponse) return;
    ssrResponseBudget.assertIsWithinBudget();
    const {
      cachedCss,
      cacheWrite,
      criticalCssCacheKey,
      html,
      isRenderCached,
      pageAssets,
      responseHtml,
      status,
    } = preparedResponse;
    setCacheHeaders(
      response,
      'Critical-Css',
      criticalCssCacheKey,
      cachedCss?.content !== undefined,
    );
    setCacheHeaders(response, 'Render', renderCacheKey, isRenderCached);
    response
      .setHeader('X-Response-Time', Date.now() - responseStartedAtMs)
      .status(status)
      .send(responseHtml);

    if (cacheWrite) {
      if (ssrResponseBudget.checkIsExpired()) {
        discardRenderPending();
      } else {
        try {
          await cacheWrite.save(cacheWrite.content);
        } catch (error) {
          request.log.error(error, 'Failed to cache SSR render');
        }
      }
    }
    if (
      criticalCssCacheKey &&
      !cachedCss?.isPending &&
      (cachedCss?.content === undefined ||
        context.shouldRefreshCriticalCssCache)
    ) {
      try {
        await cacheCriticalCss({
          cachedCss: cachedCss?.content,
          cacheKey: criticalCssCacheKey,
          cssFiles: pageAssets.css,
          renderedHtml: html,
        });
      } catch (error) {
        request.log.error(error, 'Failed to generate critical CSS');
      }
    }
  } catch (error) {
    ssrAbortController.abort(error);
    discardRenderPending();
    if (response.destroyed) return;
    // Express treats rejected strings such as "route" as routing instructions.
    throw normalizeError(error);
  } finally {
    response.off('close', handleClientDisconnect);
  }
}
