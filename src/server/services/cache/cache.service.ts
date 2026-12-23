import { env } from '@server/env';
import { buildId } from '@server/services/ssr-assets.service';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const PENDING_PREFIX = 'pending:';
const PENDING_TTL_MARGIN_MS = 1000;
const MAX_RENDER_READS = 4;
const INITIAL_DELAY_MS = 15;
const BACKOFF_FACTOR = 2;
const MS_PER_SECOND = 1000;
const salt = env.IS_PROD ? buildId : randomUUID();

async function createRedisClient() {
  // oxlint-disable-next-line unicorn/no-useless-undefined -- Skip loading the Redis driver when caching is disabled.
  if (!env.CACHE) return undefined;
  const { RedisCache } = await import('./redis.cache');
  return new RedisCache({
    connectionRetriesCount: env.REDIS_CONNECTION_RETRIES,
    readTimeoutMs: env.REDIS_READ_TIMEOUT_MS,
    redisUrl: env.INTERNAL_REDIS_URL,
  });
}

const client = await createRedisClient();

interface CacheReservation {
  release: () => Promise<boolean>;
  save: (content: string) => Promise<boolean>;
}

function createCache(namespace: string, budgetMs: number, ttlSec: number) {
  const prefix = `[${namespace}]:${salt}:`;

  async function read(key: string) {
    const content = await client?.get(prefix + key);
    const isPending = content?.startsWith(PENDING_PREFIX) ?? false;
    return { content: isPending ? undefined : content, isPending };
  }

  async function reserve(
    key: string,
    previous?: string,
  ): Promise<CacheReservation | undefined> {
    if (!client) return undefined;
    const cacheKey = prefix + key;
    const owner = PENDING_PREFIX + randomUUID();
    const acquired = await client.setIfValue({
      expectedValue: previous,
      key: cacheKey,
      ttlMs: budgetMs + PENDING_TTL_MARGIN_MS,
      value: owner,
    });
    if (!acquired) return undefined;
    return {
      release: () => client.deleteIfValue(cacheKey, owner),
      save: (content) =>
        client.setIfValue({
          expectedValue: owner,
          key: cacheKey,
          ttlMs: ttlSec * MS_PER_SECOND,
          value: content,
        }),
    };
  }

  return { read, reserve };
}

const renderCache = createCache(
  'RENDER',
  env.SSR_RESPONSE_BUDGET_MS,
  env.CACHE_RENDER_TTL_SEC,
);
const criticalCss = createCache(
  'CRITICAL-CSS',
  env.CACHE_CRITICAL_CSS_BUDGET_MS,
  env.CACHE_CRITICAL_CSS_TTL_SEC,
);

async function readRender(
  key: string,
  shouldRefresh: boolean,
  signal: AbortSignal,
): Promise<{ content?: string | undefined; reservation?: CacheReservation }> {
  let cached = await renderCache.read(key);
  if (cached.content && !shouldRefresh) return { content: cached.content };
  signal.throwIfAborted();
  if (!cached.isPending) {
    const reservation = await renderCache.reserve(key, cached.content);
    if (reservation) return { reservation };
    cached = await renderCache.read(key);
  }

  // Share only completed public renders. Each visitor keeps an independent deadline.
  for (
    let attempt = 0;
    cached.isPending && attempt < MAX_RENDER_READS;
    attempt += 1
  ) {
    const delayMs = INITIAL_DELAY_MS * BACKOFF_FACTOR ** attempt;
    // oxlint-disable-next-line no-await-in-loop -- Back off between Redis reads.
    await delay(delayMs, undefined, { signal });
    // oxlint-disable-next-line no-await-in-loop -- Only retry while another process owns the render.
    cached = await renderCache.read(key);
  }
  return { content: cached.content };
}

const cacheService = {
  criticalCss,
  initialize: () => client?.startConnecting(),
  readRender,
};

export { type CacheReservation, cacheService };
