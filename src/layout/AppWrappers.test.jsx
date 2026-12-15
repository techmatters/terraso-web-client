/*
 * Copyright © 2026 Technology Matters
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

import { act, render } from 'terraso-web-client/tests/utils';

const canonical = () => document.head.querySelector('link[rel="canonical"]');

const navigate = async path => {
  await act(async () => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
};

afterEach(() => canonical()?.remove());

test('preserves the initial canonical until navigating to another path', async () => {
  window.history.pushState({}, '', '/groups/first');
  const link = document.createElement('link');
  link.rel = 'canonical';
  link.href = 'https://app.terraso.org/groups/first';
  document.head.appendChild(link);

  await render(<div />);
  expect(canonical()).toBe(link);
  await navigate('/groups/first?source=email');
  expect(canonical()).toBe(link);
  await navigate('/landscapes/second/profile');
  expect(canonical()).toBeNull();
  await navigate('/account');
  expect(canonical()).toBeNull();
});
