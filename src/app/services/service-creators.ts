import type { ClientContext } from '@server/services';
import type { Logger } from 'pino';
import type { InjectionKey } from 'vue';

import { markRaw } from 'vue';

import { createApi } from './api.service';

type Services = ReturnType<typeof createServices>;

const servicesKey: InjectionKey<Services> = Symbol('services');

function createServices(
  context: ClientContext,
  logger: Logger,
  ssrAbortSignal?: AbortSignal,
) {
  return markRaw({
    api: createApi(context.env.CLIENT_API_URL, logger, ssrAbortSignal),
    logger,
  });
}

export { createServices, type Services, servicesKey };
