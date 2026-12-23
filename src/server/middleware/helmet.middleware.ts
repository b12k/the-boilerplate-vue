import { env } from '@server/env';
import helmet, { contentSecurityPolicy } from 'helmet';
import { randomUUID } from 'node:crypto';

const helmetMiddleware = helmet({
  contentSecurityPolicy: false,
  strictTransportSecurity: env.IS_PROD,
});

const developmentSources = env.IS_PROD
  ? []
  : [
      'http://localhost:*',
      'http://127.0.0.1:*',
      'ws://localhost:*',
      'ws://127.0.0.1:*',
    ];
const htmlSecurityMiddleware = contentSecurityPolicy({
  directives: {
    childSrc: ["'self'"],
    connectSrc: [
      "'self'",
      new URL(env.CLIENT_API_URL).origin,
      ...developmentSources,
    ],
    imgSrc: ["'self'", 'data:'],
    scriptSrc: [
      "'self'",
      (request) => {
        const nonce = randomUUID();
        Object.assign(request, { nonce });
        return `'nonce-${nonce}'`;
      },
      ...developmentSources,
      // Rspack's development eval-source-map executes modules through eval().
      ...(env.IS_PROD ? [] : ["'unsafe-eval'"]),
    ],
    // oxlint-disable-next-line unicorn/no-null -- Helmet requires null to remove this default directive.
    upgradeInsecureRequests: env.IS_PROD ? [] : null,
    workerSrc: ["'self'"],
  },
});

export { helmetMiddleware, htmlSecurityMiddleware };
