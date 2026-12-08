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

import {
  blockedRequests,
  expect,
  test,
} from '../../screenshot-regression-test/fixtures';
import { shot } from '../../screenshot-regression-test/shot';

test('story map editor renders the default document', async ({
  mount,
  page,
}) => {
  await mount('story-map-editor/Editor', { scenario: 'default' });

  await expect(
    page.getByRole('region', { name: 'Story editor Header' })
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Chapters sidebar' })
  ).toBeVisible();

  await shot(page, 'story-map-editor/default');

  // Selecting a chapter scrolls the contained StoryMap; the next shot waits for
  // smooth scrolling and the chapter camera transition to finish.
  await page.getByRole('button', { name: 'Chapter Two' }).click();
  await expect(
    page.getByRole('region', { name: 'Chapter: Chapter Two' })
  ).toBeVisible();
  await shot(page, 'story-map-editor/chapter-selected');

  // Open the media step of the selected chapter.
  await page
    .getByRole('region', { name: 'Chapter: Chapter Two' })
    .getByRole('button', { name: 'Add media' })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, 'story-map-editor/add-media');

  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  // Preview toggles the editor into the reader layout with a fresh map.
  await page.getByRole('button', { name: 'Preview draft' }).click();
  await expect(page.getByText(/You are previewing/)).toBeVisible();
  await shot(page, 'story-map-editor/preview');

  await page.getByRole('button', { name: 'Exit Preview' }).click();
  await expect(
    page.getByRole('region', { name: 'Story editor Header' })
  ).toBeVisible();

  expect(blockedRequests).toEqual([]);
});

test('story map editor renders long content', async ({ mount, page }) => {
  await mount('story-map-editor/Editor', { scenario: 'long-content' });

  await expect(
    page
      .getByRole('heading', {
        level: 1,
        name: /A very long story map title/,
      })
      .first()
  ).toBeVisible();

  await shot(page, 'story-map-editor/long-content');

  expect(blockedRequests).toEqual([]);
});

test('story map editor renders without chapters', async ({ mount, page }) => {
  await mount('story-map-editor/Editor', { scenario: 'no-chapters' });

  await expect(
    page.getByRole('button', { name: 'Title', exact: true })
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chapter One' })).toHaveCount(
    0
  );

  await shot(page, 'story-map-editor/no-chapters');

  expect(blockedRequests).toEqual([]);
});
