import type { Context } from '@server/services';

import { idempotencyConfig } from '@server/idempotency.config';
import { mapValues } from 'es-toolkit/object';
import { createHash } from 'node:crypto';
import { match } from 'path-to-regexp';

type BeforeAfterComputeKeyFunction = (
  context: Context,
  routeParams: Record<string, string>,
) => boolean | string;

type ComputeKeyFunction = (
  context: Context,
  routeParams: Record<string, string>,
) => FalsyValue | string;

type FalsyValue = 0 | false | null | undefined;

interface IdempotencyConfig {
  afterCompute?: BeforeAfterComputeKeyFunction;
  beforeCompute?: BeforeAfterComputeKeyFunction;
  paths: Record<string, ComputeKeyFunction>;
}

function hashKey(key: string) {
  return createHash('sha256').update(key).digest('base64');
}

function trimSlashes(path: string) {
  return path.replaceAll(/^\/|\/$/gu, '');
}

const cacheRules = Object.entries(idempotencyConfig.paths).map(
  ([pattern, computeKey]) => ({
    computeKey,
    matchPath: match(trimSlashes(pattern)),
  }),
);

function computeIdempotencyKey(context: Context) {
  const pathname = trimSlashes(
    (context.baseUrl + context.url).split('?')[0] ?? '',
  );
  for (const { computeKey, matchPath } of cacheRules) {
    const matched = matchPath(pathname);
    if (matched) {
      const params = mapValues(matched.params, (parameter) =>
        Array.isArray(parameter) ? parameter.join('/') : String(parameter),
      );
      const prefix = idempotencyConfig.beforeCompute?.(context, params) ?? '';
      if (prefix === false) return false;
      const key = computeKey(context, params);
      if (!key) return false;
      const suffix = idempotencyConfig.afterCompute?.(context, params) ?? '';
      if (suffix === false) return false;
      return hashKey(JSON.stringify([prefix, key, suffix]));
    }
  }
  return false;
}

export { computeIdempotencyKey, type IdempotencyConfig };
