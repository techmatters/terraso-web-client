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

// Landscape view page. Story id: `landscape-view/View`.
//
// API shapes mirror `src/landscape/components/LandscapeView.test.jsx`; the
// page renders its own map, so readiness is data (useSelectorReady) + the
// gallery map registry inside `shot()`.

import { ReactNode } from 'react';
import { setApiFixtures } from '../fixtures/api';
import { useSelectorReady } from '../fixtures/ready';
import { useStoryStore } from '../fixtures/scenario';
import { MemoryRouter, Route, Routes } from 'react-router';
import { initialState as accountInitialState } from 'terraso-client-shared/account/accountSlice';
import { AppState } from 'terraso-web-client/terrasoApi/store';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';
import LandscapeView from 'terraso-web-client/landscape/components/LandscapeView';
import landscapeReducer from 'terraso-web-client/landscape/landscapeSlice';

import theme from 'terraso-web-client/theme';

const AREA_POLYGON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-80.02, 0.81],
            [-80.04, 0.81],
            [-80.09, 0.77],
            [-80.1, 0.75],
            [-80.09, 0.71],
            [-80.1, 0.69],
            [-80.06, 0.65],
            [-80.02, 0.81],
          ],
        ],
      },
    },
  ],
};

const TEST_USER = {
  id: 'user-id',
  email: 'user@example.com',
  firstName: 'First',
  lastName: 'Last',
};

const MEMBERS = Array.from({ length: 5 }, (_, index) => ({
  node: {
    id: `member-${index}`,
    userRole: 'member',
    membershipStatus: 'APPROVED',
    user: {
      id: `user-${index}`,
      email: `member-${index}@example.com`,
      firstName: `Member ${index}`,
      lastName: 'Last Name',
    },
  },
}));

const ACCOUNT_MEMBERSHIP = {
  id: 'account-membership-id',
  userRole: 'member',
  membershipStatus: 'APPROVED',
  user: TEST_USER,
};

const DATA_ENTRIES = Array.from({ length: 6 }, (_, index) => {
  const isLink = index === 5;
  return {
    id: `de-${index}`,
    createdAt: '2022-05-20T16:25:21.536679+00:00',
    name: isLink ? 'Community links' : `Data Entry ${index}`,
    createdBy: TEST_USER,
    description: `Description ${index}`,
    size: isLink ? null : 3456,
    entryType: isLink ? 'LINK' : 'FILE',
    resourceType: isLink ? 'link' : 'txt',
    ...(isLink ? { url: 'https://www.link-6.com' } : {}),
    visualizations: { edges: [] },
  };
});

const LANDSCAPE_NODE = {
  id: 'landscape-test-id',
  slug: 'test-landscape',
  name: 'Test Landscape',
  description: 'A landscape used by the screenshot regression test suite.',
  website: 'https://www.terraso.org',
  email: 'info@terraso.org',
  location: 'EC',
  areaPolygon: JSON.stringify(AREA_POLYGON),
  membershipList: {
    membershipsCount: 6,
    accountMembership: ACCOUNT_MEMBERSHIP,
    memberships: { edges: MEMBERS },
  },
  sharedResources: {
    edges: DATA_ENTRIES.map(dataEntry => ({
      node: {
        id: `sr-${dataEntry.id}`,
        shareAccess: 'PUBLIC',
        source: dataEntry,
      },
    })),
  },
  associatedGroups: { edges: [] },
  associatedDevelopmentStrategy: { edges: [] },
};

const ACCOUNT_MEMBERSHIP_EXTRACTED = {
  ...ACCOUNT_MEMBERSHIP,
  membershipId: ACCOUNT_MEMBERSHIP.id,
  userId: ACCOUNT_MEMBERSHIP.user.id,
};

// The page expects the extracted landscape shape (parsed polygon,
// membershipInfo) while the fixture stays in GraphQL shape.
const VIEW_LANDSCAPE = {
  ...LANDSCAPE_NODE,
  areaPolygon: AREA_POLYGON,
  accountMembership: ACCOUNT_MEMBERSHIP_EXTRACTED,
  membershipInfo: {
    totalCount: 6,
    accountMembership: ACCOUNT_MEMBERSHIP_EXTRACTED,
    memberships: MEMBERS.map(edge => edge.node),
  },
};

const INITIAL_LANDSCAPE = landscapeReducer(undefined, {
  type: '@@screenshot-regression-test/init',
});

const INITIAL_STATE = {
  account: {
    ...accountInitialState,
    hasToken: true,
    currentUser: { fetching: false, data: TEST_USER },
    profile: { fetching: false, data: TEST_USER },
  },
  landscape: {
    ...INITIAL_LANDSCAPE,
    view: {
      fetching: false,
      refreshing: false,
      message: null,
      landscape: VIEW_LANDSCAPE,
    },
  },
} as unknown as Partial<AppState>;

const memoryRouter = (children: ReactNode) => (
  <MemoryRouter initialEntries={['/landscapes/test-landscape']}>
    <Routes>
      <Route path="/landscapes/:slug" element={<>{children}</>} />
    </Routes>
  </MemoryRouter>
);

const Ready = () => {
  useSelectorReady(
    state => state.landscape.view.landscape && !state.landscape.view.fetching
  );
  return null;
};

const LandscapeViewStory = () => {
  const store = useStoryStore(INITIAL_STATE);
  setApiFixtures({
    landscapesToView: {
      landscapes: { edges: [{ node: LANDSCAPE_NODE }] },
    },
  });

  return (
    <AppWrappers
      store={store}
      theme={theme}
      permissionsRules={rules}
      router={memoryRouter}
    >
      <Ready />
      <LandscapeView />
    </AppWrappers>
  );
};

export const View = LandscapeViewStory;
