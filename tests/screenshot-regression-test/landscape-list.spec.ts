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

test('landscape list renders the directory map and table', async ({
  mount,
  page,
}) => {
  await mount('landscape-list/List');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Terraso Landscapes' })
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Landscapes map' })
  ).toBeVisible();
  // Desktop renders a grid, mobile renders cards; the first match is the
  // same landscape in either layout.
  await expect(
    page.getByRole('link', { name: 'Andes Community' }).first()
  ).toBeVisible();

  await shot(page, 'landscape-list/list');

  // Keep a second capture of the directory rows; the 400px map pushes the
  // table below the fold at 1440x900 (and far below it on mobile).
  await page
    .getByRole('heading', { level: 2, name: 'Terraso Landscape Directory' })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole('link', { name: 'Blue Ridge' }).first()
  ).toBeVisible();
  await shot(page, 'landscape-list/directory');

  expect(blockedRequests).toEqual([]);
});
