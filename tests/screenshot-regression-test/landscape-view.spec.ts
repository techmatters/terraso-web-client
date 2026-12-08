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

test('landscape view renders content, members and the boundary map', async ({
  mount,
  page,
}) => {
  await mount('landscape-view/View');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Test Landscape' })
  ).toBeVisible();
  await expect(page.getByText('Ecuador')).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Landscape map' })
  ).toBeVisible();
  await expect(page.getByText('Data Entry 0')).toBeVisible();

  await shot(page, 'landscape-view/view');

  expect(blockedRequests).toEqual([]);
});
