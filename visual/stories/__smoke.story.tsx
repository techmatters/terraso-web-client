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

// Throwaway harness smoke story: proves AppWrappers accepts a router prop and
// that route-reading components see the injected location. Story id:
// `__smoke/Router`. Keep it viewport-agnostic; it runs on desktop and mobile.

import { ReactNode } from 'react';
import { useVisualReady } from '../fixtures/ready';
import { useStoryStore } from '../fixtures/scenario';
import { MemoryRouter, useLocation } from 'react-router';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';

import theme from 'terraso-web-client/theme';

const PATH = '/smoke/from-memory-router';

const memoryRouter = (children: ReactNode) => (
  <MemoryRouter initialEntries={[PATH]}>{children}</MemoryRouter>
);

const PathProbe = () => {
  const { pathname } = useLocation();

  return (
    <div
      style={{
        fontFamily: 'Lato, sans-serif',
        fontSize: 20,
        padding: 24,
        color: '#00344d',
      }}
    >
      pathname={pathname}
    </div>
  );
};

const SmokeRouter = () => {
  const store = useStoryStore();
  useVisualReady();

  return (
    <AppWrappers
      store={store}
      theme={theme}
      permissionsRules={rules}
      router={memoryRouter}
    >
      <PathProbe />
    </AppWrappers>
  );
};

export const Router = SmokeRouter;
