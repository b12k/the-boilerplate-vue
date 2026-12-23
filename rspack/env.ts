import path from 'node:path';
import { z } from 'zod';

/* oxlint-disable node/no-process-env -- Rspack environment variables are read and validated only in this module. */

const configDirname = import.meta.dirname;
const DEFAULT_WDS_PORT = 8081;
const MAX_PORT = 65_535;
const flagSchema = z.stringbool().default(false);
const envSchema = z.object({
  BUNDLER_CACHE: flagSchema,
  NODE_ENV: z.string().trim().min(1).default('production'),
  STATS_ENABLED: flagSchema,
  WDS_PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PORT)
    .default(DEFAULT_WDS_PORT),
});
const envParseResult = envSchema.safeParse(process.env);
if (!envParseResult.success) {
  throw new Error(z.prettifyError(envParseResult.error));
}
const { NODE_ENV, ...envVariables } = envParseResult.data;

const ICONS_FOLDER_PATH = path.resolve(
  configDirname,
  '../src/app/assets/icons',
);
const IS_PROD = NODE_ENV !== 'development';
const CONTEXT = path.resolve(configDirname, '..');
const OUTPUT_PUBLIC_PATH = IS_PROD
  ? '/'
  : `http://localhost:${envVariables.WDS_PORT}/`;

export const env = {
  ...envVariables,
  CONTEXT,
  ICONS_FOLDER_PATH,
  IS_PROD,
  OUTPUT_PUBLIC_PATH,
};
