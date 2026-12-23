import type { Services } from '@app/services';
import type { useStore } from '@app/store';
import type { RouteLocationNormalized } from 'vue-router';

type FetchData = (
  to: RouteLocationNormalized,
  getStore: typeof useStore,
) => Promise<void> | void;

declare module 'vue' {
  interface ComponentCustomOptions {
    fetchData?: FetchData;
    shouldRefetch?: boolean;
  }
}

declare module '@vue/runtime-core' {
  interface ComponentCustomOptions {
    fetchData?: FetchData;
    shouldRefetch?: boolean;
  }
}

declare module 'pinia' {
  export interface PiniaCustomProperties {
    $services: Services;
  }
}
