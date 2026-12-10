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

// Vite config for the screenshot regression test gallery (see screenshot-regression-test/README.md).
// Mirrors vite.config.ts but with `screenshot-regression-test/` as the root, so the app source is
// resolved through absolute aliases instead of the app-relative '/src'.

import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const projectRoot = fileURLToPath(new URL('./', import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL('./screenshot-regression-test', import.meta.url)),
  // `.env.screenshot-regression-test` lives at the repo root, not inside screenshot-regression-test/
  envDir: projectRoot,
  mode: 'screenshot-regression-test',
  plugins: [react()],
  envPrefix: 'REACT_APP_',
  define: {
    // `src/config.ts` maps this to TERRASO_ENV; anything other than
    // 'development' disables plausible's localhost pageview tracking.
    'import.meta.env.ENV': JSON.stringify('screenshot-regression-test'),
  },
  resolve: {
    // react must resolve to a single copy or hooks break across the gallery
    // and the app source.
    dedupe: ['react', 'react-dom'],
    alias: {
      // Replaces the network layer with deterministic local fixtures.
      'terraso-client-shared/terrasoApi/api': fileURLToPath(
        new URL('./screenshot-regression-test/fixtures/api.ts', import.meta.url)
      ),
      // The base config uses '/src', which is root-relative and breaks once
      // root is 'screenshot-regression-test/'.
      'terraso-web-client': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: '../build-screenshot-regression-test',
    emptyOutDir: true,
  },
});
