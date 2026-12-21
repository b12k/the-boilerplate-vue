import type { Render } from '@app/server.entry';

import { env } from '@server/env';
import { parseJson } from '@server/utils';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

interface ClientManifest {
  buildId: string;
  initial: PageAssets;
  modules: Record<string, PageAssets>;
}

interface PageAssets {
  css: Array<string>;
  js: Array<string>;
}

function getPageAssets(
  clientManifest: ClientManifest,
  modules: Array<string>,
): PageAssets {
  const css = new Set(clientManifest.initial.css);
  const js = new Set(clientManifest.initial.js);
  for (const moduleId of modules) {
    const moduleAssets = clientManifest.modules[moduleId];
    for (const file of moduleAssets?.css ?? []) css.add(file);
    for (const file of moduleAssets?.js ?? []) js.add(file);
  }
  return { css: [...css], js: [...js] };
}

// Rspack emits the SSR renderer as CommonJS, including its development require cache.
const requireRenderer = createRequire(import.meta.url);

async function readClientManifest() {
  return parseJson<ClientManifest>(
    await readFile(env.ASSETS_MANIFEST_PATH, 'utf8'),
  );
}

async function loadSsrAssets() {
  const manifest = await readClientManifest();
  if (!env.IS_PROD) {
    const ssrManifest = parseJson<Record<string, string>>(
      await readFile(env.SSR_MANIFEST_PATH, 'utf8'),
    );
    // Reload the compiled entry and lazy chunks, keeping third-party modules shared.
    for (const filename of Object.values(ssrManifest)) {
      if (filename.endsWith('.cjs')) {
        Reflect.deleteProperty(
          requireRenderer.cache,
          path.resolve(env.ASSETS_LOCATION_PATH, filename),
        );
      }
    }
  }
  // This CommonJS module is built from the typed app entry in this codebase.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const { render } = requireRenderer(env.SSR_RENDERER_PATH) as {
    render: Render;
  };

  return { manifest, render };
}

const productionAssets = env.IS_PROD ? await loadSsrAssets() : undefined;
const buildId = productionAssets?.manifest.buildId ?? env.CLIENT_VERSION;

export {
  buildId,
  type ClientManifest,
  getPageAssets,
  loadSsrAssets,
  productionAssets,
};
