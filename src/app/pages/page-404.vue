<script setup lang="ts">
  import { useHead } from '@unhead/vue';

  useHead({ title: '404 · Page not found' });
</script>

<template>
  <main
    class="grid min-h-dvh place-content-center gap-5 px-6 text-center text-slate-900"
  >
    <p class="font-mono text-emerald-700">404</p>
    <h1 class="text-4xl font-bold tracking-tight">Page not found</h1>
    <RouterLink
      class="underline underline-offset-4"
      to="/"
    >
      Back to home
    </RouterLink>
  </main>
</template>
