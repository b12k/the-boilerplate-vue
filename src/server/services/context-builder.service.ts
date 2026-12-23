import type { Request } from 'express';

import { checkIsDevelopmentDebug, clientEnv, env } from '@server/env';
import {
  createRequestPropertyExtractor,
  decodeUrlComponent,
  parseJson,
} from '@server/utils';
import { omit, pick } from 'es-toolkit/object';
import { UAParser } from 'ua-parser-js';
import { z } from 'zod';

import { buildId } from './ssr-assets.service';

type ClientContext = ReturnType<typeof getClientContext>;
type Context = ReturnType<typeof buildContext>;

const debugProperties = [
  'DEBUG_TOKEN',
  'ENV_OVERRIDES',
  'REFRESH_RENDER_CACHE',
  'REFRESH_CRITICAL_CSS_CACHE',
];
const apiOrigin = new URL(env.CLIENT_API_URL).origin;
const overridesSchema = z.strictObject({
  CACHE_CRITICAL_CSS: z.boolean().optional(),
  CACHE_RENDER: z.boolean().optional(),
  CLIENT_API_URL: z
    .url({ protocol: /^https?$/u })
    .refine((address) => {
      const url = new URL(address);
      return !url.username && !url.password && url.origin === apiOrigin;
    })
    .optional(),
  SERVE_SOURCE_MAPS: z.boolean().optional(),
});

interface Device {
  type: 'desktop' | 'mobile' | 'tablet';
}

function getClientContext(context: Context) {
  return pick(context, [
    'baseUrl',
    'buildId',
    'device',
    'env',
    'lang',
    'query',
    'url',
  ]);
}

function getDevice(request: Request): Device {
  const device = new UAParser(request.headers['user-agent']).getDevice();
  return {
    type:
      device.type === 'mobile' || device.type === 'tablet'
        ? device.type
        : 'desktop',
  };
}

function getPublicSearch(url: string) {
  const start = url.indexOf('?');
  if (start === -1) return '';
  // Retain bare flags, repeated keys and the original encoding of public parameters.
  const search = url
    .slice(start + 1)
    .split('&')
    .filter((parameter) => {
      const name = parameter.split('=', 1)[0] ?? '';
      return !debugProperties.includes(decodeUrlComponent(name));
    })
    .join('&');
  return search ? `?${search}` : '';
}

function parseOverrides(json: string) {
  try {
    return overridesSchema.safeParse(parseJson<unknown>(json)).data;
  } catch {
    // oxlint-disable-next-line unicorn/no-useless-undefined -- Invalid JSON and schema mismatches both keep the server defaults.
    return undefined;
  }
}

function getDebugSettings(request: Request, query = request.query) {
  const getRequestProperty = createRequestPropertyExtractor(request, query);
  const isDebug =
    checkIsDevelopmentDebug() ||
    (env.DEBUG_TOKEN !== undefined &&
      env.DEBUG_TOKEN === getRequestProperty('DEBUG_TOKEN'));
  const json = isDebug && getRequestProperty('ENV_OVERRIDES');
  const overrides = json ? parseOverrides(json) : undefined;
  return {
    canServeSourceMaps: overrides?.SERVE_SOURCE_MAPS ?? env.SERVE_SOURCE_MAPS,
    getRequestProperty,
    isDebug,
    overrides,
  };
}

function buildContext(request: Request) {
  const { query } = request;
  const { canServeSourceMaps, getRequestProperty, isDebug, overrides } =
    getDebugSettings(request, query);
  const shouldRefreshRenderCache =
    isDebug && getRequestProperty('REFRESH_RENDER_CACHE') === 'true';
  const shouldRefreshCriticalCssCache =
    isDebug && getRequestProperty('REFRESH_CRITICAL_CSS_CACHE') === 'true';

  const {
    CACHE_CRITICAL_CSS,
    CACHE_RENDER,
    CLIENT_API_URL,
    SERVE_SOURCE_MAPS,
  } = overrides ?? {};
  const canUseSharedCache =
    env.CACHE && !CLIENT_API_URL && SERVE_SOURCE_MAPS === undefined;
  const publicQuery: Record<string, unknown> = omit(query, debugProperties);

  return {
    baseUrl: request.baseUrl,
    buildId,
    canServeSourceMaps,
    device: getDevice(request),
    env: {
      ...clientEnv,
      CLIENT_API_URL: CLIENT_API_URL ?? clientEnv.CLIENT_API_URL,
    },
    isCriticalCssCacheEnabled:
      canUseSharedCache && (CACHE_CRITICAL_CSS ?? env.CACHE_CRITICAL_CSS),
    isDebug,
    isEnvOverridden: Boolean(overrides),
    isRenderCacheEnabled:
      canUseSharedCache && (CACHE_RENDER ?? env.CACHE_RENDER),
    lang: request.params['lang'],
    query: publicQuery,
    shouldRefreshCriticalCssCache,
    shouldRefreshRenderCache,
    url: request.path + getPublicSearch(request.url),
  };
}

export {
  buildContext,
  type ClientContext,
  type Context,
  getClientContext,
  getDebugSettings,
  getPublicSearch,
};
