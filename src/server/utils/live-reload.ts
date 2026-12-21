import type { NextFunction, Request, Response } from 'express';

import { env } from '@server/env';

import { serverState } from './server-state';

const connections = new Set<Response>();

function closeLiveReloadConnections() {
  for (const response of connections) response.end();
}

function liveReload(request: Request, response: Response, next: NextFunction) {
  if (
    !env.CLIENT_LIVE_RELOAD_PATH ||
    serverState.status === 'DRAINING' ||
    request.method !== 'GET' ||
    request.path !== `/${env.CLIENT_LIVE_RELOAD_PATH}`
  ) {
    next();
    return;
  }

  response.setHeader('Content-Type', 'text/event-stream');
  response.setHeader('Connection', 'keep-alive');
  response.setHeader('Cache-Control', 'no-cache');

  connections.add(response);
  response.once('close', () => connections.delete(response));
  response.write('data:\n\n');
}

export { closeLiveReloadConnections, liveReload };
