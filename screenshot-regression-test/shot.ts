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

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { settle } from './fixtures/maps';
import { projectScreenshotsDir } from './store';
import { Page, test } from '@playwright/test';

export type ScreenshotEntry = {
  id: string;
  file: string;
  hash: string;
  status: 'captured';
};

// Per-worker buffer: each worker writes its own index fragment, merged by
// screenshot-regression-test/globalTeardown.ts once the whole run is over.
const buffers = new Map<string, ScreenshotEntry[]>();

const writeWorkerIndex = async (dir: string, workerIndex: number) => {
  const entries = buffers.get(dir) ?? [];
  await mkdir(dir, { recursive: true });
  await writeFile(
    path.join(dir, `index.${workerIndex}.json`),
    `${JSON.stringify({ entries }, null, 2)}\n`
  );
};

const waitForFrames = (page: Page, count: number) =>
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
 * Captures `page` into the current store as `<id>.png`.
 * `id` uses story ids, so `landscape-view/view` becomes
 * `landscape-view/view.png`.
 */
export const shot = async (page: Page, id: string) => {
  const { project, workerIndex } = test.info();
  const dir = projectScreenshotsDir(project.name);
  const file = `${id}.png`;
  const absolute = path.join(dir, file);

  // The story reports readiness; a non-map story is expected to do the same.
  await page.waitForFunction(
    () =>
      document.documentElement.dataset.screenshotRegressionTestReady === 'true',
    null,
    { timeout: 60_000 }
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    return true;
  });
  await waitForFrames(page, 2);

  // Scroll/camera animations and late map sources can still be in flight;
  // `settle` is a no-op layout-wise for static stories and waits only for
  // maps that were actually registered by the browser-side registry.
  await settle(page);

  const capture = () =>
    page.screenshot({ animations: 'disabled', caret: 'hide' });

  // A map can repaint on the frame after the readiness checks (a late layer or
  // source). Capture until two consecutive frames match so the stored image is
  // stable, not merely "ready".
  let buffer = await capture();
  let stable = false;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await page.waitForTimeout(150);
    const next = await capture();
    if (next.equals(buffer)) {
      buffer = next;
      stable = true;
      break;
    }
    buffer = next;
  }
  if (!stable) {
    console.warn(
      `[screenshot-regression-test] ${id}: screenshot did not stabilise after 4 frames`
    );
  }

  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, buffer);

  const entry: ScreenshotEntry = {
    id,
    file,
    hash: createHash('sha256').update(buffer).digest('hex'),
    status: 'captured',
  };

  const entries = (buffers.get(dir) ?? []).filter(item => item.id !== id);
  entries.push(entry);
  buffers.set(dir, entries);

  await writeWorkerIndex(dir, workerIndex);

  return entry;
};
