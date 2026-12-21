import { loggerService } from '@server/services/logger.service';
import { setTimeout as delay } from 'node:timers/promises';
import { createClient } from 'redis';

const RECONNECT_DELAY_MS = 1000;
const RETRY_COOLDOWN_MS = 5000;
const CONNECTION_TIMEOUT_MS = 1000;
const COMMAND_TIMEOUT_MS = 1000;
const MAX_PENDING_COMMANDS = 256;

interface ConditionalCacheWriteParams {
  expectedValue: string | undefined;
  key: string;
  ttlMs: number;
  value: string;
}

interface RedisCacheOptions {
  connectionRetriesCount: number;
  readTimeoutMs: number;
  redisUrl: string;
}

export class RedisCache {
  private client?: ReturnType<RedisCache['createClient']>;

  private isConnecting = false;
  private retryAtMs = 0;

  public constructor(private readonly options: RedisCacheOptions) {}

  private static async connectClient(
    client: ReturnType<RedisCache['createClient']>,
  ) {
    const timerAbortController = new AbortController();
    try {
      await Promise.race([
        client.connect(),
        RedisCache.timeoutConnection(timerAbortController.signal),
      ]);
    } finally {
      timerAbortController.abort();
    }
  }

  private static logError(error: unknown) {
    loggerService.logger.error(error, '[RedisCache] Redis cache unavailable');
  }

  private static async timeoutConnection(timerAbortSignal: AbortSignal) {
    await delay(CONNECTION_TIMEOUT_MS, undefined, {
      signal: timerAbortSignal,
    });
    throw new Error('[RedisCache] Connection timed out');
  }

  public async deleteIfValue(key: string, expectedValue: string) {
    const { client } = this;
    if (!client?.isReady) return false;
    try {
      const deletedKeysCount = await this.waitForCommand(
        client,
        'DELEX IFEQ',
        client.delEx(key, {
          condition: 'IFEQ',
          matchValue: expectedValue,
        }),
      );
      return deletedKeysCount === 1;
    } catch (error) {
      RedisCache.logError(error);
      return false;
    }
  }

  public async get(key: string) {
    const { client } = this;
    if (!client?.isReady) {
      if (performance.now() >= this.retryAtMs) this.startConnecting();
      // oxlint-disable-next-line unicorn/no-useless-undefined -- A disconnected cache is a miss.
      return undefined;
    }
    try {
      const cachedValue = await this.waitForCommand(
        client,
        'GET',
        client.get(key),
        this.options.readTimeoutMs,
      );
      return cachedValue ?? undefined;
    } catch (error) {
      RedisCache.logError(error);
      // oxlint-disable-next-line unicorn/no-useless-undefined -- A failed cache read is a miss.
      return undefined;
    }
  }

  public async setIfValue({
    expectedValue,
    key,
    ttlMs,
    value,
  }: ConditionalCacheWriteParams) {
    const { client } = this;
    if (!client?.isReady) return false;
    try {
      const setReply = await this.waitForCommand(
        client,
        expectedValue === undefined ? 'SET NX' : 'SET IFEQ',
        client.set(key, value, {
          ...(expectedValue === undefined
            ? { condition: 'NX' }
            : { condition: 'IFEQ', matchValue: expectedValue }),
          expiration: { type: 'PX', value: ttlMs },
        }),
      );
      return setReply === 'OK';
    } catch (error) {
      RedisCache.logError(error);
      return false;
    }
  }

  public startConnecting() {
    if (this.isConnecting) return;
    this.connect().catch((error: unknown) => RedisCache.logError(error));
  }

  private async connect() {
    const attemptsCount = this.options.connectionRetriesCount + 1;
    this.isConnecting = true;
    try {
      for (
        let attemptIndex = 0;
        attemptIndex < attemptsCount;
        attemptIndex += 1
      ) {
        if (attemptIndex > 0) {
          // oxlint-disable-next-line no-await-in-loop -- Delay separates sequential connection attempts.
          await delay(RECONNECT_DELAY_MS);
        }

        const client = this.createClient();
        this.client = client;
        try {
          // oxlint-disable-next-line no-await-in-loop -- Connection attempts must run sequentially.
          await RedisCache.connectClient(client);
          loggerService.logger.info(
            {
              connectionAttempt: attemptIndex + 1,
              connectionAttempts: attemptsCount,
            },
            '[RedisCache] Connected',
          );
          return;
        } catch (error) {
          client.destroy();
          loggerService.logger.error(
            {
              connectionAttempt: attemptIndex + 1,
              connectionAttempts: attemptsCount,
              err: error,
            },
            '[RedisCache] Connection attempt failed',
          );
        }
      }
      // Let the next read after cooldown start a new bounded attempt.
      this.retryAtMs = performance.now() + RETRY_COOLDOWN_MS;
    } finally {
      this.isConnecting = false;
    }
  }

  private createClient() {
    const client = createClient({
      commandsQueueMaxLength: MAX_PENDING_COMMANDS,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: CONNECTION_TIMEOUT_MS,
        // The bounded loop owns retries, including handshake timeouts.
        reconnectStrategy: false,
      },
      url: this.options.redisUrl,
    });
    client.on('error', (error: unknown) => {
      if (!this.isConnecting) RedisCache.logError(error);
    });
    client.on('terminated', () => {
      if (!this.isConnecting) this.resetConnection(client);
    });
    return client;
  }

  private resetConnection(client: ReturnType<RedisCache['createClient']>) {
    if (client !== this.client) return;
    // Reject queued commands before allowing another request to use this connection.
    delete this.client;
    client.destroy();
    this.startConnecting();
  }

  private async waitForCommand<T>(
    client: ReturnType<RedisCache['createClient']>,
    commandName: string,
    commandPromise: Promise<T>,
    timeoutMs = COMMAND_TIMEOUT_MS,
  ) {
    const commandStartedAtMs = performance.now();
    const timerAbortController = new AbortController();
    const timeoutMessage = `[RedisCache] ${commandName} timed out after ${timeoutMs} ms; operation unconfirmed`;
    const commandTimeout = delay(timeoutMs, undefined, {
      signal: timerAbortController.signal,
    }).then(() => {
      this.resetConnection(client);
      throw new Error(timeoutMessage);
    });
    try {
      const commandResult = await Promise.race([
        commandPromise,
        commandTimeout,
      ]);
      if (performance.now() - commandStartedAtMs >= timeoutMs) {
        this.resetConnection(client);
        throw new Error(timeoutMessage);
      }
      return commandResult;
    } finally {
      timerAbortController.abort();
    }
  }
}
