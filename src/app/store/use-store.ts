import type { Pinia } from 'pinia';

import { stores } from './stores';

function createUseStore(pinia?: Pinia) {
  function getStore<Name extends keyof typeof stores>(
    name: Name,
  ): ReturnType<(typeof stores)[Name]>;
  function getStore(name: keyof typeof stores) {
    return stores[name](pinia);
  }

  return getStore;
}

const useStore = createUseStore();

export { createUseStore, useStore };
