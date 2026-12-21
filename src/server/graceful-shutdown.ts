import type { Server } from 'node:http';

import { env } from './env';
import { loggerService } from './services/logger.service';
import { closeLiveReloadConnections, serverState } from './utils';

const budgetMs = env.SHUTDOWN_BUDGET_MS;
const { logger } = loggerService;

function forceShutdown(reason: string, error?: Error) {
  logger.error({ budgetMs, err: error, reason }, 'Forced server shutdown');
  // oxlint-disable-next-line node/no-process-exit -- A stuck request must not block shutdown.
  process.exit(1);
}

export function installGracefulShutdown(server: Server) {
  function handleSignal(signal: string) {
    if (serverState.status === 'DRAINING') return;
    serverState.status = 'DRAINING';
    const startedAtMs = performance.now();
    logger.info({ budgetMs, signal }, 'Server shutdown started');
    setTimeout(() => forceShutdown('SHUTDOWN_TIMEOUT'), budgetMs);

    // Responses finishing after close() would otherwise keep their sockets idle.
    server.keepAliveTimeout = 1;
    server.keepAliveTimeoutBuffer = 0;
    closeLiveReloadConnections();
    server.close((error) => {
      if (error) forceShutdown('SHUTDOWN_FAILED', error);
      logger.info(
        { durationMs: performance.now() - startedAtMs, signal },
        'Server shutdown completed',
      );
      // oxlint-disable-next-line node/no-process-exit -- Only HTTP responses must finish.
      process.exit(0);
    });
  }

  process.on('SIGINT', handleSignal);
  process.on('SIGTERM', handleSignal);
}
