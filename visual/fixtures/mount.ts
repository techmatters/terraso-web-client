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

import { test as base } from '@playwright/test';

type GalleryWindow = Window & {
  mount: (request: {
    story: string;
    props?: Record<string, unknown>;
  }) => Promise<void>;
  unmount: () => void;
  visualStories: string[];
};

export type Mount = (
  story: string,
  props?: Record<string, unknown>
) => Promise<void>;

export const test = base.extend<{ mount: Mount }>({
  mount: async ({ page, baseURL }, use) => {
    await use(async (story, props) => {
      await page.goto(baseURL ?? '/');
      await page.waitForFunction(
        () => typeof (window as unknown as GalleryWindow).mount === 'function'
      );
      // Rejections from `window.mount` surface here as a test failure.
      await page.evaluate(
        async request => {
          await (window as unknown as GalleryWindow).mount(request);
        },
        { story, props }
      );
    });
  },
});
