import { createUseStore } from '@app/store';
import { expect, test } from '@rstest/core';
import { createPinia } from 'pinia';

test('each app reads its own language from the hydrated context store', () => {
  const english = createPinia();
  const german = createPinia();
  english.state.value = { context: { lang: 'en' } };
  german.state.value = { context: { lang: 'de' } };

  const useEnglishStore = createUseStore(english);
  const useGermanStore = createUseStore(german);

  expect(useEnglishStore('context').lang).toBe('en');
  expect(useGermanStore('context').lang).toBe('de');
});
