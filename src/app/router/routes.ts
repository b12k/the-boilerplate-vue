import type { RouteRecordRaw } from 'vue-router';

type RouteRecordRawNamed = RouteRecordRaw & { name: string };

export const routes: Array<RouteRecordRawNamed> = [
  {
    component: () => import('@app/pages/page-home.vue'),
    name: 'home',
    path: '/',
  },
  {
    component: () => import('@app/pages/page-404.vue'),
    meta: { responseCode: 404 },
    name: 'notFound',
    path: '/:pathMatch(.*)*',
  },
];
