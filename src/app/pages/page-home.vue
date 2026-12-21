<script setup lang="ts">
  import { useStore } from '@app/store';
  import { useHead } from '@unhead/vue';

  const { env } = useStore('context');
  const repository = 'https://github.com/b12k/the-boilerplate-vue';
  const description =
    'A Vue 3 starter with server-side rendering, typed state and Redis caching. Built with TypeScript and Rspack.';
  useHead({
    meta: [{ content: description, name: 'description' }],
    title: 'The Boilerplate Vue',
  });

  const actionClass =
    'inline-flex h-12 items-center justify-center gap-2.5 rounded-xl px-5 text-[15px] font-semibold transition-colors';
</script>

<template>
  <main class="min-h-dvh overflow-hidden bg-[#fafcfb] text-[#152827]">
    <div class="mx-auto flex min-h-dvh w-[88%] max-w-6xl flex-col">
      <header class="flex items-center justify-between py-7 sm:py-9">
        <div
          class="flex items-center gap-2.5 text-2xl font-bold tracking-tight"
        >
          <svg
            aria-hidden="true"
            width="34"
            height="36"
            viewBox="0 0 34 36"
          >
            <path
              fill="#152827"
              d="m1 25 16 9 16-9-5-3-11 6-11-6z"
            />
            <path
              fill="#259574"
              d="m1 17 16 9 16-9-5-3-11 6-11-6z"
            />
            <path
              fill="#42c991"
              d="m1 10 16 9 16-9-16-9z"
            />
          </svg>
          b12k
        </div>
        <div class="flex items-center gap-5">
          <span
            class="rounded-md bg-[#e7f2ed] px-2.5 py-1 font-mono text-xs text-emerald-800"
          >
            v{{ env.CLIENT_VERSION }}
          </span>
          <a
            :href="repository"
            class="flex items-center gap-2 text-sm font-semibold hover:text-emerald-700"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path
                d="M12 .7a11.6 11.6 0 0 0-3.7 22.6c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.7-1.3-1.7-1.1-.8.1-.8.1-.8 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.7.4-1.2.8-1.5-2.7-.3-5.4-1.3-5.4-5.8 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.2-3.2 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.5-2.7 5.5-5.4 5.8.5.4.9 1.1.9 2.2v3.2c0 .3.2.7.8.6A11.6 11.6 0 0 0 12 .7Z"
              />
            </svg>
            GitHub
          </a>
        </div>
      </header>

      <section
        class="grid flex-1 items-center gap-4 pt-10 pb-5 md:grid-cols-[1.15fr_1fr] md:gap-0 md:py-12"
      >
        <div class="relative z-10">
          <h1
            class="text-[clamp(2.5rem,12vw,5.5rem)] leading-[1.01] font-bold tracking-[-0.072em] md:text-[min(5.8vw,4.9rem)]"
          >
            The Boilerplate
            <br />
            <span class="text-[#16845c]">Vue</span>
          </h1>
          <p
            class="mt-6 max-w-[26em] text-lg leading-relaxed text-[#556764] sm:text-xl"
          >
            {{ description }}
          </p>
          <div class="mt-9 flex flex-wrap gap-3">
            <a
              :class="actionClass"
              class="bg-[#12362f] text-white hover:bg-emerald-800"
              :href="`${repository}#start-in-minutes`"
            >
              Get started
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                viewBox="0 0 24 24"
              >
                <path d="M3 12h17m-7-7 7 7-7 7" />
              </svg>
            </a>
            <a
              :class="actionClass"
              class="border border-slate-200 bg-white hover:bg-slate-50"
              :href="`${repository}#make-it-yours`"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linejoin="round"
                viewBox="0 0 24 24"
              >
                <path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14" />
              </svg>
              Documentation
            </a>
          </div>
        </div>

        <svg
          aria-hidden="true"
          class="mx-auto w-full max-w-md overflow-visible md:max-w-none"
          viewBox="0 0 520 480"
        >
          <defs>
            <pattern
              id="grid"
              width="80"
              height="44"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M0 0 80 44M80 0 0 44"
                stroke="#9abdb2"
                stroke-width=".8"
              />
            </pattern>
            <radialGradient id="fade">
              <stop stop-color="white" />
              <stop
                offset="1"
                stop-color="white"
                stop-opacity="0"
              />
            </radialGradient>
            <mask id="edge">
              <ellipse
                cx="260"
                cy="240"
                rx="410"
                ry="340"
                fill="url(#fade)"
              />
            </mask>
            <linearGradient
              id="mint"
              x2="1"
              y2="1"
            >
              <stop stop-color="#97fbd3" />
              <stop
                offset="1"
                stop-color="#25c482"
              />
            </linearGradient>
            <linearGradient
              id="slate"
              x2="1"
              y2="1"
            >
              <stop stop-color="#4d716d" />
              <stop
                offset="1"
                stop-color="#152e31"
              />
            </linearGradient>
            <path
              id="plate"
              d="M240-99q20-11 40 0l161 88q20 11 0 22l-161 88q-20 11-40 0L79 11Q59 0 79-11Z"
            />
            <path
              id="rim"
              d="M69 0v14q0 5 10 11l161 88q20 11 40 0l161-88q10-6 10-11V0L260 87Z"
            />
            <filter
              id="blur"
              x="-40%"
              y="-80%"
              width="180%"
              height="260%"
            >
              <feGaussianBlur stdDeviation="16" />
            </filter>
          </defs>
          <path
            fill="url(#grid)"
            mask="url(#edge)"
            d="M-150-100h820v680h-820z"
          />
          <g
            fill="#54c99a"
            stroke="#54c99a"
          >
            <path
              fill="none"
              d="m80 88-60 33v44l80 44m340-99 60 33v44l-80 44M40 308l-40 22 120 66m340-99 60 33-80 44"
            />
            <circle
              cx="20"
              cy="165"
              r="4"
            />
            <circle
              cx="440"
              cy="110"
              r="4"
            />
            <circle
              cx="120"
              cy="396"
              r="4"
            />
            <circle
              cx="520"
              cy="330"
              r="4"
            />
          </g>
          <g transform="translate(0 324)">
            <use
              href="#plate"
              y="32"
              fill="#164035"
              opacity=".2"
              filter="url(#blur)"
            />
            <use
              href="#rim"
              fill="#10282a"
            />
            <use
              href="#plate"
              fill="url(#slate)"
              stroke="#152e31"
            />
            <path
              stroke="#66efb3"
              stroke-width="4"
              stroke-linecap="round"
              d="m98 29 3 1.6m8 4.4 3 1.6m8 4.4 3 1.6"
            />
          </g>
          <g transform="translate(0 234)">
            <use
              href="#rim"
              fill="#139e72"
            />
            <use
              href="#plate"
              fill="url(#mint)"
              stroke="#1cbd87"
            />
            <use
              href="#plate"
              transform="translate(26 0) scale(.9)"
              fill="none"
              stroke="#eafff6"
            />
          </g>
          <path
            stroke="#378971"
            stroke-dasharray="4 5"
            d="M79 147v172m362-172v172M260 253v178"
          />
          <g transform="translate(0 144)">
            <use
              href="#plate"
              transform="translate(39 30) scale(.85)"
              fill="#166f58"
              opacity=".18"
              filter="url(#blur)"
            />
            <use
              href="#rim"
              fill="#d5e7e1"
              stroke="#92b7ad"
            />
            <use
              href="#plate"
              fill="white"
              stroke="#92b7ad"
            />
            <g transform="matrix(1 .55 -1 .55 260 0) translate(0 -16.5)">
              <path
                fill="#40bd88"
                d="M-70-44h28L0 28l42-72h28L0 77Z"
              />
              <path
                fill="#31495c"
                d="M-42-44h26L0-17l16-27h26L0 28Z"
              />
            </g>
          </g>
        </svg>
      </section>

      <footer
        class="grid grid-cols-2 gap-6 border-t border-[#dbe6e2] py-9 sm:grid-cols-3 lg:flex lg:justify-between lg:py-12"
      >
        <span>
          <svg viewBox="0 0 32 32">
            <path
              fill="#41b883"
              d="M0 3h6l10 17L26 3h6L16 31Z"
            />
            <path
              fill="#34495e"
              d="M6 3h6l4 7 4-7h6L16 20Z"
            />
          </svg>
          Vue.js
        </span>
        <span>
          <svg viewBox="0 0 32 32">
            <rect
              width="32"
              height="32"
              rx="4"
              fill="#3178c6"
            />
            <text
              x="5"
              y="27"
              font-size="18"
              font-weight="bold"
              fill="white"
            >
              TS
            </text>
          </svg>
          TypeScript
        </span>
        <span>
          <svg viewBox="0 0 32 32">
            <path
              fill="#58b986"
              d="M16 15Q3 7 7 3l6 3Q16-6 19 6l6-3q4 4-9 12"
            />
            <path
              fill="#ffce58"
              d="M6 23Q7 9 16 9t10 14q0 8-10 8T6 23"
            />
            <path
              stroke="#403827"
              stroke-width="2"
              stroke-linecap="round"
              d="M11 20v1m10-1v1m-7 2q2 2 4 0"
            />
          </svg>
          Pinia
        </span>
        <span>
          <svg viewBox="0 0 32 32">
            <path
              fill="#ff9d31"
              d="M16 0 30 8v16l-14 8-14-8V8Z"
            />
            <path
              fill="#f06131"
              d="m16 16 14-8v16l-14 8z"
            />
            <path
              fill="white"
              d="M16 5 9 18h6l-2 9 10-14h-6l4-8Z"
            />
          </svg>
          Rspack
        </span>
        <span>
          <svg viewBox="0 0 32 32">
            <path
              fill="#04b9e8"
              d="M16 6q-6 0-8 7 3-4 7-1c3 2 4 5 9 5q6 0 8-7-3 4-7 1c-3-2-4-5-9-5M8 16q-6 0-8 7 3-4 7-1c3 2 4 5 9 5q6 0 8-7-3 4-7 1c-3-2-4-5-9-5"
            />
          </svg>
          Tailwind CSS
        </span>
        <span>
          <svg viewBox="0 0 32 32">
            <path
              fill="#ba251c"
              d="M1 8h30v16l-15 6-15-6Z"
            />
            <path
              fill="#ef4136"
              d="m1 8 15-6 15 6-15 6Zm0 6 15 6 15-6v3l-15 6-15-6Z"
            />
            <path
              stroke="white"
              stroke-width="2"
              d="m11 7 5-2 5 2-5 2Z"
            />
          </svg>
          Redis
        </span>
      </footer>
    </div>
  </main>
</template>

<style scoped>
  h1 span::after {
    color: #152827;
    content: '.';
  }

  footer span {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-weight: 600;
    color: #465956;
    letter-spacing: -0.025em;
  }

  footer svg {
    width: 1.6rem;
    height: 1.6rem;
  }
</style>
