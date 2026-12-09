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

// Shared by the browser-side registry (mapRegistry.ts) and the Node-side
// readiness helper (maps.ts). Keep this module free of runtime imports so the
// Node helper never pulls mapbox-gl (or a DOM) into the Playwright process.

export type ScreenshotRegressionTestMapHandle = {
  loaded: () => boolean;
  areTilesLoaded: () => boolean;
  isStyleLoaded: () => boolean;
  isMoving: () => boolean;
  getStyle: () => { sources?: Record<string, unknown> } | undefined;
  isSourceLoaded: (id: string) => boolean;
  triggerRepaint: () => void;
  remove: () => void;
};

declare global {
  interface Window {
    __screenshotRegressionTestMaps?: Set<ScreenshotRegressionTestMapHandle>;
  }
}
