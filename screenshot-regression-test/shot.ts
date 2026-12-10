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

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { settle, waitForFrames } from './fixtures/maps';
import { projectScreenshotsDir } from './store';
import { Page, test } from '@playwright/test';

/**
 * Captures `page` into the current store as `<id>.png`:
 * `.screenshots/<store>/<project>/landscape-view/view.png`.
 *
 * `id` is free-form; story-based ids (`<story>/<export>`) keep the store
 * navigable once several screenshots exist per page.
 */
export const shot = async (page: Page, id: string) => {
  const { project } = test.info();
  const file = path.join(projectScreenshotsDir(project.name), `${id}.png`);

  // The story reports readiness (see fixtures/ready.tsx); one that never
  // signals it fails the capture instead of storing a loading state.
  await page.waitForSelector('[data-screenshot-regression-test-ready="true"]', {
    state: 'attached',
    timeout: 60_000,
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    return true;
  });
  await waitForFrames(page, 2);

  // Scroll/camera animations and late map sources can still be in flight;
  // `settle` waits for mounted maps to report idle plus a stable scroll position.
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

  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, buffer);

  return file;
};
