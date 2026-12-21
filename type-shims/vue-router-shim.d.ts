declare module 'vue-router' {
  interface RouteMeta {
    responseCode?: number | undefined;
    shouldAwaitPrefetch?: boolean;
  }
}

export type { RouteMeta } from 'vue-router';
