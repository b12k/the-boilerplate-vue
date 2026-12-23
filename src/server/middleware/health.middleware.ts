import type { Request, Response } from 'express';

import { env } from '@server/env';
import { buildId } from '@server/services/ssr-assets.service';
import { serverState } from '@server/utils';

const SERVICE_UNAVAILABLE_STATUS = 503;
const serviceStartedAtMs = Date.now();

export function healthMiddleware(_: Request, response: Response) {
  const { status } = serverState;
  const isReady = status === 'OK';
  response
    .setHeader('Cache-Control', 'no-store')
    .status(isReady ? 200 : SERVICE_UNAVAILABLE_STATUS)
    .json({
      buildId,
      ready: isReady,
      status,
      uptime: Date.now() - serviceStartedAtMs,
      version: env.CLIENT_VERSION,
    });
}
