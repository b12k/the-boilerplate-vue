import type { IdempotencyConfig } from './services';

export const idempotencyConfig: IdempotencyConfig = {
  // Only share public renders. Add a rule for each new cacheable route.
  beforeCompute: ({ device }) => device.type,
  paths: {
    '/:lang': ({ query }, params) =>
      Object.keys(query).length === 0 && params['lang'],
  },
};
