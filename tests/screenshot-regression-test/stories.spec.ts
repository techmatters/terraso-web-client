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
import { expect, test } from '../../screenshot-regression-test/fixtures';
import {
  screenshotsDir,
  storiesFile,
} from '../../screenshot-regression-test/store';

// Enumerates every story the gallery registered and mounts it once with no
// props. This catches broken imports/exports and stories that throw on mount,
// and writes `stories.json` so later phases can tell which stories were never
// screenshotted. It intentionally takes no screenshots.
test('every story mounts', async ({ mount, page }) => {
  test.skip(
    test.info().project.name !== 'desktop',
    'story enumeration runs once (desktop)'
  );

  await page.goto('/');
  const stories = await page.evaluate(
    () => window.screenshotRegressionTestStories
  );

  expect(stories.length).toBeGreaterThan(0);

  for (const id of stories) {
    try {
      await mount(id);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `[screenshot-regression-test] story "${id}" failed to mount: ${detail}`
      );
    }
  }

  const sorted = [...stories].sort();
  await mkdir(screenshotsDir, { recursive: true });
  await writeFile(storiesFile, `${JSON.stringify(sorted, null, 2)}\n`);
});
