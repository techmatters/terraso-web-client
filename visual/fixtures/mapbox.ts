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
import { test as base } from '@playwright/test';

const visualRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const STYLE_FILE = path.join(visualRoot, 'public', 'map', 'style.json');
const GLYPH_FILE = path.join(visualRoot, 'fixtures', 'map', 'glyphs-0-255.pbf');

const DEFAULT_ORIGIN = 'http://localhost:4173';

// Every request that tries to leave localhost. Reset per test.
export const blockedRequests: string[] = [];

const isLocal = (url: string, origin: string) =>
  url.startsWith('data:') ||
  url.startsWith('blob:') ||
  url.startsWith('about:') ||
  url.startsWith(`${origin}/`) ||
  url === origin;

export const test = base.extend({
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
      console.log(`[visual] BLOCKED non-local request: ${url}`);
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
      console.log(`[visual] mapbox api aborted: ${pathname}`);
      await route.abort('blockedbyclient');
    });

    await context.route('https://events.mapbox.com/**', async route => {
      console.log(`[visual] mapbox events aborted: ${route.request().url()}`);
      await route.abort('blockedbyclient');
    });

    // Fontstack names contain spaces/commas, so the files are served from
    // visual/fixtures/map instead of Vite's public dir.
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
