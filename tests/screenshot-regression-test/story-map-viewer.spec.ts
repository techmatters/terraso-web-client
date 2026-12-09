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
  // Asserted only: capturing here is not byte-stable even with the map effects
  // disabled. Five runs produced three distinct PNGs (~160-260 pixels off by up
  // to 4/255, scattered along the globe's edge), so the capture would be a
  // permanent false diff.
  await page
    .getByRole('link', { name: 'Where the city meets the watershed' })
    .click();
  await expect(
    page.getByRole('region', {
      name: 'Chapter: Where the city meets the watershed',
    })
  ).toBeVisible();
});
