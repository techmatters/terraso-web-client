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

import { expect, test } from '../../screenshot-regression-test/fixtures/mapbox';
import { shot } from '../../screenshot-regression-test/shot';

test('story map viewer renders title, chapters and the map', async ({
  mount,
  page,
}) => {
  await mount('story-map-viewer/Viewer');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Stories from the Andes' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: 'A screenshot regression test story map',
    })
  ).toBeVisible();

  await shot(page, 'story-map-viewer/viewer');

  // The outline link scrolls to the chapter and starts its camera transition.
  // This capture has been observed to differ between runs by a few units per
  // channel along tile seams and the globe limb (Mapbox's first style build is
  // wall-clock sensitive). The determinism bar is `compare.mjs` reporting 0
  // changed: pixel-identical images are classified `identical` even when the
  // PNG bytes differ, and the report shows that reason on the card.
  await page
    .getByRole('link', { name: 'Where the city meets the watershed' })
    .click();
  await expect(
    page.getByRole('region', {
      name: 'Chapter: Where the city meets the watershed',
    })
  ).toBeVisible();
  await shot(page, 'story-map-viewer/chapter');
});

test('story map viewer renders a title-only story map', async ({
  mount,
  page,
}) => {
  await mount('story-map-viewer/TitleOnly');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Stories from the Andes' })
  ).toBeVisible();

  await shot(page, 'story-map-viewer/title-only');
});
