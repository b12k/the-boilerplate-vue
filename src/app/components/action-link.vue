<script setup lang="ts">
  import { computed } from 'vue';

  const { href, variant = 'primary' } = defineProps<{
    href: string;
    variant?: 'primary' | 'secondary';
  }>();

  const variantClass = computed(() =>
    variant === 'secondary'
      ? 'border border-slate-200 bg-white hover:bg-slate-50'
      : 'bg-[#12362f] text-white hover:bg-emerald-800',
  );
</script>

<template>
  <a
    :href="href"
    class="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl px-5 text-[15px] font-semibold transition-colors"
    :class="variantClass"
  >
    <slot />
  </a>
</template>
