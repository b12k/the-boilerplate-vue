import { expect, test } from '@rstest/core';
import { parseEnv } from '@server/env/env-schema';

test('caching is off by default without Redis settings', () => {
  const env = parseEnv({
    ACCEPTED_LANGUAGES: 'en',
    CLIENT_API_URL: 'https://api.example.com',
    DEFAULT_LANGUAGE: 'en',
  });

  expect(env.CACHE).toBe(false);
});
