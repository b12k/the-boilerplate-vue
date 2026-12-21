import { z } from 'zod';

import { envDefaults } from './env-defaults';

const LANG_CHARS_COUNT = 2;

const languageSchema = z.string().trim().length(LANG_CHARS_COUNT);
const nonEmptyStringSchema = z.string().trim().min(1);
const positiveNumberSchema = z.coerce.number().int().min(1);
const logLevelSchema = z.enum([
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
]);
const acceptedLanguagesSchema = z
  .string()
  .transform((languages) => languages.split(',').map((lang) => lang.trim()))
  .pipe(z.array(languageSchema).min(1));
const envSchema = z
  .object({
    ACCEPTED_LANGUAGES: acceptedLanguagesSchema,
    CACHE: z.stringbool().default(envDefaults.CACHE),
    CACHE_CRITICAL_CSS: z.stringbool().default(envDefaults.CACHE_CRITICAL_CSS),
    CACHE_CRITICAL_CSS_BUDGET_MS: positiveNumberSchema.default(
      envDefaults.CACHE_CRITICAL_CSS_BUDGET_MS,
    ),
    CACHE_CRITICAL_CSS_MAX_HTML_BYTES: positiveNumberSchema.default(
      envDefaults.CACHE_CRITICAL_CSS_MAX_HTML_BYTES,
    ),
    CACHE_CRITICAL_CSS_MAX_QUEUE: z.coerce
      .number()
      .int()
      .min(0)
      .default(envDefaults.CACHE_CRITICAL_CSS_MAX_QUEUE),
    CACHE_CRITICAL_CSS_MAX_THREADS: positiveNumberSchema.default(
      envDefaults.CACHE_CRITICAL_CSS_MAX_THREADS,
    ),
    CACHE_CRITICAL_CSS_TTL_SEC: positiveNumberSchema.default(
      envDefaults.CACHE_CRITICAL_CSS_TTL_SEC,
    ),
    CACHE_RENDER: z.stringbool().default(envDefaults.CACHE_RENDER),
    CACHE_RENDER_TTL_SEC: positiveNumberSchema.default(
      envDefaults.CACHE_RENDER_TTL_SEC,
    ),
    CLIENT_API_URL: z.url({ protocol: /^https?$/u }).refine((address) => {
      const url = new URL(address);
      return !url.username && !url.password;
    }, 'CLIENT_API_URL is public and must not include credentials'),
    CLIENT_LIVE_RELOAD_PATH: nonEmptyStringSchema.default(
      envDefaults.CLIENT_LIVE_RELOAD_PATH,
    ),
    DEBUG_TOKEN: z.uuid().optional(),
    DEFAULT_LANGUAGE: languageSchema,
    DEVELOPMENT_DEBUG: z.stringbool().default(envDefaults.DEVELOPMENT_DEBUG),
    LOG_LEVEL: logLevelSchema.default(envDefaults.LOG_LEVEL),
    NODE_ENV: nonEmptyStringSchema.default(envDefaults.NODE_ENV),
    PORT: positiveNumberSchema.default(envDefaults.PORT),
    REDACT_LOGS: z.stringbool().default(envDefaults.REDACT_LOGS),
    SERVE_SOURCE_MAPS: z.stringbool().default(envDefaults.SERVE_SOURCE_MAPS),
    SHUTDOWN_BUDGET_MS: positiveNumberSchema.default(
      envDefaults.SHUTDOWN_BUDGET_MS,
    ),
    SSR_RESPONSE_BUDGET_MS: positiveNumberSchema.default(
      envDefaults.SSR_RESPONSE_BUDGET_MS,
    ),
  })
  .refine(
    ({ ACCEPTED_LANGUAGES, DEFAULT_LANGUAGE }) =>
      ACCEPTED_LANGUAGES.includes(DEFAULT_LANGUAGE),
    {
      error: 'DEFAULT_LANGUAGE must be included in ACCEPTED_LANGUAGES',
      path: ['DEFAULT_LANGUAGE'],
    },
  );

const redisSchema = z.object({
  REDIS_CONNECTION_RETRIES: z.coerce
    .number()
    .int()
    .min(0)
    .default(envDefaults.REDIS_CONNECTION_RETRIES),
  REDIS_HOST: nonEmptyStringSchema,
  REDIS_PASSWORD: z.string(),
  REDIS_PORT: positiveNumberSchema,
  REDIS_READ_TIMEOUT_MS: positiveNumberSchema.default(
    envDefaults.REDIS_READ_TIMEOUT_MS,
  ),
});

export function parseEnv(input: NodeJS.ProcessEnv) {
  const settings = envSchema.safeParse(input);
  if (!settings.success) throw new Error(z.prettifyError(settings.error));
  if (!settings.data.CACHE) return { ...settings.data, CACHE: false as const };

  const redis = redisSchema.safeParse(input);
  if (!redis.success) throw new Error(z.prettifyError(redis.error));
  const { REDIS_HOST, REDIS_PASSWORD, REDIS_PORT } = redis.data;
  const url = new URL(`redis://${REDIS_HOST}:${REDIS_PORT}`);
  if (REDIS_PASSWORD) {
    url.username = 'default';
    url.password = encodeURIComponent(REDIS_PASSWORD);
  }
  return {
    ...settings.data,
    ...redis.data,
    CACHE: true as const,
    INTERNAL_REDIS_URL: url.href,
  };
}
