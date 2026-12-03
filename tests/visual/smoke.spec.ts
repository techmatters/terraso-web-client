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

import { blockedRequests, expect, test } from '../../visual/fixtures';
import { shot } from '../../visual/shot';

// Proves the AppWrappers router seam: the story injects a MemoryRouter and a
// route-reading component renders the path it was given. Runs on desktop and
// mobile, so it must stay viewport-agnostic.
test('__smoke/Router renders the injected path', async ({ mount, page }) => {
  await mount('__smoke/Router');

  await expect(
    page.getByText('pathname=/smoke/from-memory-router')
  ).toBeVisible();

  await shot(page, '__smoke/Router');

  expect(blockedRequests).toEqual([]);
});
