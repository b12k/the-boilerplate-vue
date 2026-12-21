import type { AxiosError } from 'axios';
import type { NextFunction, Request, Response } from 'express';

import { checkIsDevelopmentDebug, env } from '@server/env';
import { getDebugRequestValue, getDebugValue } from '@server/utils';

import { getMaybeContext } from './context.middleware';
import { htmlSecurityMiddleware } from './helmet.middleware';

const MIN_ERROR_STATUS = 400;
const MAX_ERROR_STATUS = 599;

export function errorMiddleware(
  error: AxiosError | Error,
  request: Request,
  response: Response,
  next: NextFunction,
) {
  const context = getMaybeContext();
  const diagnostics = {
    context: context && getDebugValue(context),
    env: getDebugValue(env),
    error: getDebugValue(error),
    request: getDebugRequestValue(request),
    response: getDebugValue(response),
  };
  request.log.error(diagnostics, error.message);
  if (response.headersSent) {
    next(error);
    return;
  }

  response.setHeader('Cache-Control', 'no-store');
  if (!response.hasHeader('Content-Security-Policy')) {
    htmlSecurityMiddleware(request, response, (policyError) => {
      if (policyError) throw policyError;
    });
  }
  const status = 'status' in error ? error.status : undefined;
  const statusCode = 'statusCode' in error ? error.statusCode : undefined;
  const responseCode =
    [status, statusCode].find(
      (code): code is number =>
        typeof code === 'number' &&
        Number.isInteger(code) &&
        code >= MIN_ERROR_STATUS &&
        code <= MAX_ERROR_STATUS,
    ) ?? 500;

  if (!checkIsDevelopmentDebug()) {
    response.status(responseCode).render('500', { responseCode });
    return;
  }

  response.status(responseCode).render('500-development', {
    message: error.message,
    nonce: request.nonce,
    sections: [
      {
        code: error.stack ?? error.message,
        label: 'Stack',
        language: 'plaintext',
      },
      ...Object.entries(diagnostics).flatMap(([label, value]) =>
        value === undefined
          ? []
          : [
              {
                code: JSON.stringify(value, undefined, '  '),
                label,
                language: 'json',
              },
            ],
      ),
    ],
  });
}
