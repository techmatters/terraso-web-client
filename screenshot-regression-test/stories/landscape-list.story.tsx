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

// Landscape directory page. Story id: `landscape-list/List`.
//
// API shapes mirror `src/landscape/components/LandscapeList.test.jsx`
// (`query landscapes` returns `landscapes.edges[].node`); the page renders
// its own map + cluster layer.

import { ReactNode } from 'react';
import { setApiFixtures } from '../fixtures/api';
import { useSelectorReady } from '../fixtures/ready';
import { useStoryStore } from '../fixtures/scenario';
import { MemoryRouter } from 'react-router';
import { initialState as accountInitialState } from 'terraso-client-shared/account/accountSlice';
import { AppState } from 'terraso-web-client/terrasoApi/store';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';
import LandscapeList from 'terraso-web-client/landscape/components/LandscapeList';
import landscapeReducer from 'terraso-web-client/landscape/landscapeSlice';

import theme from 'terraso-web-client/theme';

const TEST_USER = {
  id: 'user-id',
  email: 'user@example.com',
  firstName: 'First',
  lastName: 'Last',
};

const ACCOUNT_MEMBERSHIP = {
  id: 'membership-id',
  userRole: 'member',
  membershipStatus: 'APPROVED',
  user: TEST_USER,
};

type LandscapeSeed = {
  slug: string;
  name: string;
  description: string;
  website: string;
  location: string;
  members: number;
  lat: number;
  lng: number;
  member: boolean;
};

const SEEDS: LandscapeSeed[] = [
  {
    slug: 'andes-community',
    name: 'Andes Community',
    description: 'Highland farms and páramo around the Andes.',
    website: 'https://www.andes-community.org',
    location: 'EC',
    members: 23,
    lat: -0.21,
    lng: -78.5,
    member: true,
  },
  {
    slug: 'blue-ridge',
    name: 'Blue Ridge',
    description: 'Forested ridges and mountain farms.',
    website: 'https://www.blue-ridge.org',
    location: 'US',
    members: 59,
    lat: -0.25,
    lng: -78.55,
    member: false,
  },
  {
    slug: 'cedar-valley',
    name: 'Cedar Valley',
    description: 'A river valley with mixed agriculture.',
    website: 'https://www.cedar-valley.org',
    location: 'EC',
    members: 2,
    lat: -0.18,
    lng: -78.62,
    member: false,
  },
  {
    slug: 'delta-watershed',
    name: 'Delta Watershed',
    description: 'Wetlands and the communities that depend on them.',
    website: 'https://www.delta-watershed.org',
    location: 'EC',
    members: 28,
    lat: -0.32,
    lng: -78.45,
    member: true,
  },
  {
    slug: 'evergreen-hills',
    name: 'Evergreen Hills',
    description: 'Smallholder farms on steep hillsides.',
    website: 'https://www.evergreen-hills.org',
    location: 'EC',
    members: 6,
    lat: -0.12,
    lng: -78.4,
    member: false,
  },
  {
    slug: 'foothill-gardens',
    name: 'Foothill Gardens',
    description: 'Urban and peri-urban food gardens.',
    website: 'https://www.foothill-gardens.org',
    location: 'EC',
    members: 9,
    lat: -0.38,
    lng: -78.66,
    member: false,
  },
];

const ACCOUNT_MEMBERSHIP_EXTRACTED = {
  ...ACCOUNT_MEMBERSHIP,
  membershipId: ACCOUNT_MEMBERSHIP.id,
  userId: ACCOUNT_MEMBERSHIP.user.id,
};

const NODES = SEEDS.map(seed => ({
  id: `landscape-${seed.slug}`,
  slug: seed.slug,
  name: seed.name,
  description: seed.description,
  website: seed.website,
  location: seed.location,
  centerCoordinates: { lat: seed.lat, lng: seed.lng },
  membershipList: {
    membershipsCount: seed.members,
    accountMembership: seed.member ? ACCOUNT_MEMBERSHIP : null,
  },
}));

const LIST_LANDSCAPES = NODES.map(node => {
  const accountMembership = node.membershipList.accountMembership
    ? ACCOUNT_MEMBERSHIP_EXTRACTED
    : undefined;
  return {
    ...node,
    membershipList: undefined,
    areaPolygon: null,
    accountMembership,
    membershipInfo: {
      totalCount: node.membershipList.membershipsCount,
      accountMembership,
      memberships: [],
    },
  };
});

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
    list: {
      fetching: false,
      landscapes: LIST_LANDSCAPES,
    },
  },
} as unknown as Partial<AppState>;

const memoryRouter = (children: ReactNode) => (
  <MemoryRouter initialEntries={['/landscapes']}>{children}</MemoryRouter>
);

const Ready = () => {
  useSelectorReady(
    state =>
      !state.landscape.list.fetching &&
      state.landscape.list.landscapes.length > 0
  );
  return null;
};

const LandscapeListStory = () => {
  const store = useStoryStore(INITIAL_STATE);
  setApiFixtures({
    landscapes: {
      landscapes: { edges: NODES.map(node => ({ node })) },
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
      <LandscapeList />
    </AppWrappers>
  );
};

export const List = LandscapeListStory;
