import { pick } from 'es-toolkit/object';
import { readFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import path from 'node:path';

import { parseJson } from '../utils/parse-json';
import { parseEnv } from './env-schema';

/* oxlint-disable node/no-process-env -- Server environment variables are read and validated only in this module. */
const envVariables = parseEnv(process.env);
process.env['NODE_ENV'] ??= envVariables.NODE_ENV;
const { version: CLIENT_VERSION } = parseJson<{ version: string }>(
  await readFile(new URL('../../../package.json', import.meta.url), 'utf8'),
);
const { dirname } = import.meta;
const serverDirname = path.resolve(dirname, '..');
const IS_PROD = envVariables.NODE_ENV !== 'development';
const ASSETS_LOCATION_PATH = path.resolve(serverDirname, '../../dist');
const PUBLIC_PATH = path.resolve(ASSETS_LOCATION_PATH, 'public');
const ASSETS_MANIFEST_PATH = path.resolve(PUBLIC_PATH, 'manifest.json');
const SSR_RENDERER_PATH = path.resolve(ASSETS_LOCATION_PATH, 'ssr/index.cjs');
const SSR_MANIFEST_PATH = path.resolve(
  ASSETS_LOCATION_PATH,
  'ssr/manifest.json',
);
const VIEWS_PATH = path.resolve(serverDirname, 'views');
const FAVICON_PATH = path.resolve(PUBLIC_PATH, 'favicon.ico');

const env = {
  ...envVariables,
  ASSETS_LOCATION_PATH,
  ASSETS_MANIFEST_PATH,
  CLIENT_LIVE_RELOAD_PATH: IS_PROD
    ? undefined
    : envVariables.CLIENT_LIVE_RELOAD_PATH,
  CLIENT_VERSION,
  FAVICON_PATH,
  HOSTNAME: hostname(),
  IS_PROD,
  PUBLIC_PATH,
  SSR_MANIFEST_PATH,
  SSR_RENDERER_PATH,
  VIEWS_PATH,
};

const PRIVATE_SETTING_PATTERN = /PASSWORD|TOKEN|SECRET|INTERNAL|HIDDEN/iu;
function getClientEnv<T extends object>(settings: T) {
  type ClientKey = Extract<keyof T, `CLIENT_${string}`>;
  return pick(
    settings,
    Object.keys(settings).filter(
      (name): name is ClientKey =>
        name.startsWith('CLIENT_') && !PRIVATE_SETTING_PATTERN.test(name),
    ),
  );
}
const clientEnv = getClientEnv(env);

// Diagnostic output requires both a development server and an explicit opt-in.
function checkIsDevelopmentDebug() {
  return !env.IS_PROD && env.DEVELOPMENT_DEBUG;
}

export {
  checkIsDevelopmentDebug,
  clientEnv,
  env,
  getClientEnv,
  PRIVATE_SETTING_PATTERN,
};
