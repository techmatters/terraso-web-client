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

// Node-side settling helpers used by `shot()`. The browser side of map
// readiness is the `data-map-idle` attribute that `src/gis/components/Map.jsx`
// maintains on every map container.

import type { Page } from '@playwright/test';

const MAP_TIMEOUT = 20_000;
const LAYOUT_TIMEOUT = 5_000;

/** Lets the browser paint `count` animation frames (mapbox repaint + tiles). */
export const waitForFrames = (page: Page, count: number) =>
  page.evaluate(
    frames =>
      new Promise<void>(resolve => {
        let remaining = frames;
        const tick = () => {
          remaining -= 1;
          if (remaining <= 0) {
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    count
  );

/**
 * Waits for scroll positions to stop changing. `scrollIntoView({ behavior:
 * 'smooth' })` (used by the story map sidebar) outlives the determinism
 * stylesheet, so interaction screenshots must wait it out.
 */
export const waitForLayoutStable = async (
  page: Page,
  timeout = LAYOUT_TIMEOUT
) => {
  await page.evaluate(
    limit =>
      new Promise<void>(resolve => {
        const started = performance.now();
        let previous = '';
        let stableFrames = 0;

        const snapshot = () => {
          const values: number[] = [
            document.scrollingElement?.scrollTop ?? 0,
            document.scrollingElement?.scrollLeft ?? 0,
            window.scrollX,
            window.scrollY,
          ];
          document.querySelectorAll<HTMLElement>('*').forEach(element => {
            if (element.scrollTop || element.scrollLeft) {
              values.push(element.scrollTop, element.scrollLeft);
            }
          });
          return values.join(',');
        };

        const tick = () => {
          const current = snapshot();
          stableFrames = current === previous ? stableFrames + 1 : 0;
          previous = current;

          if (stableFrames >= 4 || performance.now() - started > limit) {
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };

        requestAnimationFrame(tick);
      }),
    timeout
  );
};

/**
 * Full settle: layout/scroll first, then every mounted mapbox map must report
 * idle. Resolves immediately when no map is mounted (non-map stories).
 */
export const settle = async (page: Page) => {
  await waitForLayoutStable(page);

  try {
    await page.waitForFunction(
      () => {
        const maps = [
          ...document.querySelectorAll<HTMLElement>('.mapboxgl-map'),
        ];
        return (
          maps.length === 0 ||
          maps.every(element => element.dataset.mapIdle === 'true')
        );
      },
      undefined,
      { timeout: MAP_TIMEOUT }
    );
  } catch (error) {
    const mounted = await page.evaluate(
      () => [...document.querySelectorAll('.mapboxgl-map')].length
    );
    throw new Error(
      `[screenshot-regression-test] ${mounted} mounted map(s) did not report ` +
        `[data-map-idle] within ${MAP_TIMEOUT}ms ` +
        `(${error instanceof Error ? error.message : String(error)})`
    );
  }

  // Mapbox paints on the frame after `idle`; two frames make sure the last
  // repaint is on the canvas before the screenshot is taken.
  await waitForFrames(page, 2);
};
