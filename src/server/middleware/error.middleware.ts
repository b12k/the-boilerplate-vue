import type { AxiosError } from 'axios';
import type { NextFunction, Request, Response } from 'express';

import {
  formatDebugJson,
  formatDebugRequest,
  redactText,
  SsrResponseTimeoutError,
} from '@server/utils';
import { readFile } from 'node:fs/promises';
import { STATUS_CODES } from 'node:http';

import { getContext, getDebugDetails } from './context.middleware';
import { htmlSecurityMiddleware } from './helmet.middleware';

const MIN_ERROR_STATUS = 400;
const MAX_ERROR_STATUS = 599;
let picoCss = '';

async function getDebugStyles() {
  if (picoCss) return picoCss;
  try {
    picoCss = await readFile(
      new URL(import.meta.resolve('@picocss/pico')),
      'utf8',
    );
  } catch {
    // Diagnostics must remain readable even if the stylesheet is unavailable.
    return '';
  }
  return picoCss;
}

export async function errorMiddleware(
  error: AxiosError | Error,
  request: Request,
  response: Response,
  next: NextFunction,
) {
  if (error instanceof SsrResponseTimeoutError) {
    request.log.error(
      {
        budgetMs: error.budgetMs,
        code: error.code,
        elapsedMs: error.elapsedMs,
        err: error,
        requestId: request.requestId,
        route: request.originalUrl,
      },
      error.message,
    );
  } else {
    request.log.error(error);
  }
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

  const debug = getDebugDetails(request);
  if (!debug) {
    response.status(responseCode).render('500', { responseCode });
    return;
  }

  response.status(responseCode).render('500-debug', {
    debug,
    errorName: redactText(error.name),
    message: redactText(error.message),
    nonce: request.nonce,
    panels: [
      { json: formatDebugRequest(request), label: 'Request' },
      { json: formatDebugJson(getContext()), label: 'Context' },
      { json: formatDebugJson(error), label: 'Error' },
      { json: formatDebugJson(debug.env.visible), label: 'Environment' },
    ],
    picoCss: await getDebugStyles(),
    responseCode,
    responseStatus: STATUS_CODES[responseCode],
    stack: redactText(error.stack ?? error.message),
  });
}
