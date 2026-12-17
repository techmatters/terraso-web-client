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

import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'tests/screenshot-regression-test',
  fullyParallel: true,
  // The web server builds the gallery before the first test; tests themselves
  // only need to wait for map `idle`.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  retries: 1,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'UTC',
    trace: 'off',
    video: 'off',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        viewport: { width: 1440, height: 900 },
        // WebGL through SwiftShader: no GPU on CI runners.
        launchOptions: {
          args: [
            '--enable-unsafe-swiftshader',
            '--use-gl=angle',
            '--use-angle=swiftshader',
          ],
        },
      },
    },
    {
      // Chromium: Playwright ignores `isMobile` for Firefox, and the app's
      // mobile layout cares about the device pixel ratio/viewport.
      name: 'mobile',
      use: {
        ...devices['Pixel 7'],
        // Deterministic screenshots: the device descriptor sets 2.625.
        deviceScaleFactor: 1,
        launchOptions: {
          args: [
            '--enable-unsafe-swiftshader',
            '--use-gl=angle',
            '--use-angle=swiftshader',
          ],
        },
      },
      // The editor replaces the form with a small-screen preview on mobile;
      // the create/edit flow is desktop only for the same reason.
      testIgnore: [
        '**/story-map-editor.spec.ts',
        '**/story-map-update.spec.ts',
      ],
    },
  ],
  webServer: {
    command:
      'npm run build:screenshot-regression-test && npx vite preview --config vite.screenshot-regression-test.config.ts ' +
      `--port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
