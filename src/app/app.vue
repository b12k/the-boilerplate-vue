<script lang="ts" setup>
  import { useStore } from '@app/store';
  import { useHead } from '@unhead/vue';
  import { useScrollRestoration } from 'vue-router/experimental';

  const context = useStore('context');
  useHead({ htmlAttrs: { lang: () => context.lang?.toString() } });
  useScrollRestoration();
</script>

<template>
  <RouterView v-slot="{ Component }">
    <Transition
      name="page"
      mode="out-in"
    >
      <component :is="Component" />
    </Transition>
  </RouterView>
</template>
