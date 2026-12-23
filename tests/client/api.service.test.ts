import { createApi } from '@app/services/api.service';
import { expect, test } from '@rstest/core';
import { pino } from 'pino';

test('a request with the same cancelKey replaces the previous request', async () => {
  const api = createApi('https://api.example.com', pino({ level: 'silent' }));
  api.defaults.adapter = (config) =>
    Promise.resolve({
      config,
      data: config.url,
      headers: {},
      status: 200,
      statusText: 'OK',
    });

  const options = { cancelKey: 'article.fetchArticle' };
  const first = api.get('/articles/1', options);
  const latest = api.get('/articles/2', options);

  await expect(first).rejects.toMatchObject({ code: 'ERR_CANCELED' });
  await expect(latest).resolves.toMatchObject({ data: '/articles/2' });
});
