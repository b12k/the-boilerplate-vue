import type { NextFunction, Request, Response } from 'express';

import { getDebugSettings } from '@server/services';

export function sourceMapsMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  let pathname = request.path;
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    response.sendStatus(404);
    return;
  }

  if (/\.map$/iu.test(pathname)) {
    if (!getDebugSettings(request).canServeSourceMaps) {
      response.sendStatus(404);
      return;
    }
    response.setHeader('Cache-Control', 'private, no-store');
  }

  next();
}
