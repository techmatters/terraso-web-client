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

// Node-side readiness helpers used by `shot()` and specs. The browser side of
// the map registry lives in mapRegistry.ts.

import type { ScreenshotRegressionTestMapHandle } from './mapTypes';
import type { Page } from '@playwright/test';

const MAP_TIMEOUT = 20_000;
const LAYOUT_TIMEOUT = 5_000;

type MapState = {
  ready: boolean;
  style: boolean;
  loaded: boolean;
  tiles: boolean;
  moving: boolean;
  sources: Record<string, boolean>;
  error?: string;
};

const readMapStates = (): MapState[] => {
  const maps = window.__screenshotRegressionTestMaps;
  if (!maps || maps.size === 0) {
    return [];
  }

  return [...maps].map((map: ScreenshotRegressionTestMapHandle) => {
    try {
      const sources = Object.keys(map.getStyle()?.sources ?? {});
      const sourceStates = Object.fromEntries(
        sources.map(id => [id, map.isSourceLoaded(id)])
      );
      const state = {
        style: map.isStyleLoaded(),
        loaded: map.loaded(),
        tiles: map.areTilesLoaded(),
        moving: map.isMoving(),
        sources: sourceStates,
      };
      return {
        ...state,
        ready:
          state.style &&
          state.loaded &&
          state.tiles &&
          !state.moving &&
          Object.values(sourceStates).every(Boolean),
      };
    } catch (error) {
      return {
        ready: false,
        style: false,
        loaded: false,
        tiles: false,
        moving: false,
        sources: {},
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });
};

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
 * Waits until every map the gallery registered reports a loaded style, no
 * pending tiles/sources and a settled camera. Resolves immediately when no map
 * is mounted (non-map stories).
 */
export const waitForMapsIdle = async (page: Page, timeout = MAP_TIMEOUT) => {
  const deadline = Date.now() + timeout;
  let states = await page.evaluate(readMapStates);

  // A map may be created in the effect that runs immediately after the
  // readiness flag is set; give registration one short grace period before
  // deciding this is a map-less story.
  if (states.length === 0) {
    await page.waitForTimeout(50);
    states = await page.evaluate(readMapStates);
    if (states.length === 0) {
      return;
    }
  }

  while (Date.now() < deadline) {
    if (states.every(state => state.ready)) {
      // Sources/layers are added by React effects after the map's own `load`
      // event; re-check once so a "ready" snapshot taken before those effects
      // ran cannot end the wait early.
      await page.waitForTimeout(100);
      const confirm = await page.evaluate(readMapStates);
      if (confirm.every(state => state.ready)) {
        await page.evaluate(() => {
          window.__screenshotRegressionTestMaps?.forEach(map =>
            map.triggerRepaint()
          );
        });
        await waitForFrames(page, 2);
        return;
      }
      states = confirm;
      continue;
    }

    await page.evaluate(() => {
      window.__screenshotRegressionTestMaps?.forEach(map =>
        map.triggerRepaint()
      );
    });
    await page.waitForTimeout(100);
    states = await page.evaluate(readMapStates);
  }

  throw new Error(
    `[screenshot-regression-test] maps did not settle within ${timeout}ms: ${JSON.stringify(states)}`
  );
};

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

/** Full settle: layout/scroll first, then any mounted maps. */
export const settle = async (page: Page) => {
  await waitForLayoutStable(page);
  await waitForMapsIdle(page);
};
