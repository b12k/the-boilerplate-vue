import ActionLink from '@app/components/action-link.vue';
import { expect, test } from '@rstest/core';
import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';

test('ActionLink renders the destination and the default slot', async () => {
  const link = h(ActionLink, { href: '/guide' }, () => 'Read the guide');

  const html = await renderToString(link);

  expect(html).toContain('<a ');
  expect(html).toContain('href="/guide"');
  expect(html).toContain('Read the guide');
});
