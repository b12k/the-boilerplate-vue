import type { Configuration } from '@rspack/core';

import { baseConfig } from './config.base';
import { env } from './env';
import {
  createImageLoader,
  cssIgnoreLoader,
  ssrResourcesLoader,
} from './loaders';
import { createManifestPlugin, createProgressPlugin } from './plugins';
import { getCacheConfig } from './utils';

export default {
  ...baseConfig,
  cache: env.BUNDLER_CACHE && getCacheConfig('server', env.IS_PROD),
  devtool: 'source-map',
  entry: {
    index: './src/app/server.entry.ts',
  },
  externals: [
    ({ context, request }, resolveExternal) => {
      if (
        !request ||
        request.includes('!') ||
        request.startsWith('.') ||
        // Bundle ESM-only entries and their private dependencies, keeping Vue shared.
        request === 'vue-router/experimental' ||
        (context?.includes('node_modules') && request !== 'vue') ||
        request.startsWith('@app/') ||
        request.startsWith('@server/')
      ) {
        resolveExternal();
        return;
      }

      resolveExternal(undefined, `commonjs ${request}`);
    },
  ],
  externalsPresets: {
    node: true,
  },
  module: {
    rules: [
      ...baseConfig.module.rules,
      ssrResourcesLoader,
      createImageLoader(true),
      cssIgnoreLoader,
    ],
  },
  optimization: {
    minimize: false,
  },
  output: {
    chunkFilename: './ssr/[id].cjs',
    filename: './ssr/index.cjs',
    library: {
      type: 'commonjs2',
    },
  },
  plugins: [
    ...baseConfig.plugins,
    ...(env.IS_PROD ? [] : [createManifestPlugin(true)]),
    createProgressPlugin(true),
  ],
  target: 'node',
  watch: !env.IS_PROD,
} satisfies Configuration;
