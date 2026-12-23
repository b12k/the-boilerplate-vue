import type { NextFunction, Request, Response } from 'express';

import { checkIsDevelopmentDebug, env } from '@server/env';
import {
  getDebugRequestValue,
  getDebugValue,
  getErrorField,
  normalizeError,
} from '@server/utils';

import { getMaybeContext } from './context.middleware';
import { htmlSecurityMiddleware } from './helmet.middleware';

const MIN_ERROR_STATUS = 400;
const MAX_ERROR_STATUS = 599;

function getResponseCode(error: Error) {
  const status = getErrorField(error, 'status');
  const statusCode = getErrorField(error, 'statusCode');
  return (
    [status, statusCode].find(
      (code): code is number =>
        typeof code === 'number' &&
        Number.isInteger(code) &&
        code >= MIN_ERROR_STATUS &&
        code <= MAX_ERROR_STATUS,
    ) ?? 500
  );
}

function stringifySection(section: unknown) {
  try {
    return JSON.stringify(section, undefined, '  ');
  } catch {
    return '"[Unavailable]"';
  }
}

export function errorMiddleware(
  cause: unknown,
  request: Request,
  response: Response,
  next: NextFunction,
) {
  const error = normalizeError(cause);
  const context = getMaybeContext();
  const errorMessage = getErrorField(error, 'message');
  const message =
    typeof errorMessage === 'string' ? errorMessage : 'Unknown error';
  const diagnostics = {
    context: context && getDebugValue(context),
    env: getDebugValue(env),
    error: getDebugValue(error),
    request: getDebugRequestValue(request),
    response: getDebugValue(response),
  };
  request.log.error(diagnostics, message);
  if (response.headersSent) {
    next(error);
    return;
  }

  const responseCode = getResponseCode(error);
  response.setHeader('Cache-Control', 'no-store');
  if (!response.hasHeader('Content-Security-Policy')) {
    htmlSecurityMiddleware(request, response, (policyError) => {
      if (policyError) throw policyError;
    });
  }
  if (!checkIsDevelopmentDebug()) {
    response.status(responseCode).render('500', { responseCode });
    return;
  }

  const stack = getErrorField(error, 'stack');
  response.status(responseCode).render('500-development', {
    message,
    nonce: request.nonce,
    sections: [
      {
        code: typeof stack === 'string' && stack ? stack : message,
        label: 'Stack',
        language: 'plaintext',
      },
      ...Object.entries(diagnostics).flatMap(([label, value]) =>
        value === undefined
          ? []
          : [
              {
                code: stringifySection(value),
                label,
                language: 'json',
              },
            ],
      ),
    ],
  });
}
