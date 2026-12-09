/*
 * Copyright © 2021-2023 Technology Matters
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see https://www.gnu.org/licenses/.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';

const screenshotRegressionTestRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const STYLE_FILE = path.join(
  screenshotRegressionTestRoot,
  'public',
  'map',
  'style.json'
);
const GLYPH_FILE = path.join(
  screenshotRegressionTestRoot,
  'fixtures',
  'map',
  'glyphs-0-255.pbf'
);
// The gallery's Vite root is `screenshot-regression-test`, so the app's own `public/` assets are
// not copied into the build. Stories that reference them (story map media)
// are served from the repo copy instead of duplicating binaries.
const APP_PUBLIC_DIR = path.join(screenshotRegressionTestRoot, '..', 'public');

const DEFAULT_ORIGIN = 'http://localhost:4173';

// `Map` adds the mapbox terrain DEM source unless `disableElevation` is set.
// StoryMap and LandscapeListMap leave the default on, so the DEM TileJSON has
// to resolve locally. Every tile URL points at one static grayscale PNG: with
// pitch 0 the flat DEM is invisible, but the source still reports loaded and
// mapbox never tries to reach api.mapbox.com for a real terrain tile.
const terrainTilejson = (origin: string) =>
  JSON.stringify({
    tilejson: '2.2.0',
    name: 'screenshot-regression-test offline terrain',
    tiles: [`${origin}/map/terrain.png?z={z}&x={x}&y={y}`],
    minzoom: 0,
    maxzoom: 14,
    encoding: 'mapbox',
    scheme: 'xyz',
  });

const TERRAIN_PATHS = new Set([
  '/v4/mapbox.mapbox-terrain-dem-v1',
  '/v4/mapbox.mapbox-terrain-dem-v1.json',
]);

// Every request that tries to leave localhost. Reset per test.
export const blockedRequests: string[] = [];

const isLocal = (url: string, origin: string) =>
  url.startsWith('data:') ||
  url.startsWith('blob:') ||
  url.startsWith('about:') ||
  url.startsWith(`${origin}/`) ||
  url === origin;

export const test = base.extend<{ blockedRequestsGuard: void }>({
  // Auto fixture: every test that uses this `test` object fails when a request
  // tried to leave localhost. Asserted in a teardown so it runs after the test
  // body without the specs repeating the assertion.
  blockedRequestsGuard: [
    async ({ baseURL }, use) => {
      await use();
      expect(blockedRequests, `requests must stay on ${baseURL}`).toEqual([]);
    },
    { auto: true },
  ],

  // Overriding `context` installs routing before the first page exists, so
  // nothing can slip out during navigation.
  context: async ({ context, baseURL }, use) => {
    const origin = baseURL ? new URL(baseURL).origin : DEFAULT_ORIGIN;
    const style = readFileSync(STYLE_FILE, 'utf8');
    const glyphs = readFileSync(GLYPH_FILE);

    blockedRequests.length = 0;

    // Registered first: later routes win in Playwright.
    await context.route('**/*', async route => {
      const url = route.request().url();
      if (isLocal(url, origin)) {
        await route.fallback();
        return;
      }
      blockedRequests.push(url);
      console.log(
        `[screenshot-regression-test] BLOCKED non-local request: ${url}`
      );
      await route.abort('blockedbyclient');
    });

    await context.route('https://api.mapbox.com/**', async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname.startsWith('/styles/v1/')) {
        await route.fulfill({
          status: 200,
          headers: {
            'content-type': 'application/json',
            'access-control-allow-origin': '*',
          },
          body: style,
        });
        return;
      }
      if (TERRAIN_PATHS.has(pathname)) {
        await route.fulfill({
          status: 200,
          headers: {
            'content-type': 'application/json',
            'access-control-allow-origin': '*',
          },
          body: terrainTilejson(origin),
        });
        return;
      }
      console.log(
        `[screenshot-regression-test] mapbox api aborted: ${pathname}`
      );
      await route.abort('blockedbyclient');
    });

    await context.route('https://events.mapbox.com/**', async route => {
      console.log(
        `[screenshot-regression-test] mapbox events aborted: ${route.request().url()}`
      );
      await route.abort('blockedbyclient');
    });

    await context.route('**/landscape/*.jpg', async route => {
      const { pathname } = new URL(route.request().url());
      const file = path.join(APP_PUBLIC_DIR, pathname.replace(/^\//, ''));
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
        body: readFileSync(file),
      });
    });

    // Fontstack names contain spaces/commas, so the files are served from
    // screenshot-regression-test/fixtures/map instead of Vite's public dir.
    await context.route('**/map/glyphs/**', async route => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/x-protobuf' },
        body: glyphs,
      });
    });

    await use(context);
  },
});

export { expect } from '@playwright/test';
