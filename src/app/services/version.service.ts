import type { ClientContext } from '@server/services';
import type { Logger } from 'pino';

import { create as createAxios } from 'axios';

const VERSION_CHECK_INTERVAL_MS = 60_000;
const VERSION_CHECK_TIMEOUT_MS = 3000;

function createVersionService(context: ClientContext, logger: Logger) {
  const healthClient = createAxios({ timeout: VERSION_CHECK_TIMEOUT_MS });
  let isStarted = false;
  let isChecking = false;
  // oxlint-disable-next-line init-declarations -- Polling starts only while the document is visible.
  let timer: ReturnType<typeof setInterval> | undefined;

  function checkIsPollingActive() {
    return isStarted && !document.hidden;
  }

  async function checkVersion() {
    if (!checkIsPollingActive() || isChecking) return;
    isChecking = true;
    try {
      const {
        data: { buildId },
      } = await healthClient.get<{ buildId: string }>('/health');
      if (checkIsPollingActive() && buildId && buildId !== context.buildId) {
        globalThis.location.reload();
      }
    } catch (error) {
      if (checkIsPollingActive()) {
        logger.warn({ error }, 'Application version check failed');
      }
    } finally {
      isChecking = false;
    }
  }

  function requestCheck() {
    checkVersion().catch((error: unknown) => logger.error(error));
  }

  function handleVisibilityChange() {
    clearInterval(timer);
    if (document.hidden) return;
    requestCheck();
    timer = setInterval(requestCheck, VERSION_CHECK_INTERVAL_MS);
  }

  function start() {
    if (isStarted) return;
    isStarted = true;
    document.addEventListener('visibilitychange', handleVisibilityChange);
    handleVisibilityChange();
  }

  function stop() {
    isStarted = false;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }

  return { start, stop };
}

export { createVersionService };
