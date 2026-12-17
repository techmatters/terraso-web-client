/*
 * Copyright © 2021-2023 Technology Matters
 *
 * This program is free software: you can redistribute it and/or modify it
 * under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or (at your
 * option) any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License
 * for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see https://www.gnu.org/licenses/.
 */

// Stateful story map create/edit flow. Story id: `story-map-update/Flow`.
// The story starts at `/tools/story-maps/new`; typing a title autosaves through
// the real thunk and navigates to the edit route, where the rest of the flow
// (chapters, media, map layer, alignment and preview) runs against the
// in-memory fixture server (`fixtures/storyMapServer.ts`).

import { useEffect, useState } from 'react';
import { setApiFixtures } from '../fixtures/api';
import { useVisualReady } from '../fixtures/ready';
import { useStoryStore } from '../fixtures/scenario';
import { createStoryMapServer } from '../fixtures/storyMapServer';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { initialState as accountInitialState } from 'terraso-client-shared/account/accountSlice';
import { AppState, useSelector } from 'terraso-web-client/terrasoApi/store';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';
import StoryMapNew from 'terraso-web-client/storyMap/components/StoryMapNew';
import StoryMapUpdate from 'terraso-web-client/storyMap/components/StoryMapUpdate';

import theme from 'terraso-web-client/theme';

const FlowReadiness = () => {
  const location = useLocation();
  const formData = useSelector(state => state.storyMap.form.data);
  const ready =
    location.pathname === '/tools/story-maps/new' || Boolean(formData);
  useEffect(() => {
    if (window.location.pathname !== location.pathname) {
      window.history.replaceState(null, '', location.pathname);
    }
  }, [location.pathname]);
  useVisualReady(ready);
  return null;
};

const StoryMapUpdateFlow = () => {
  const [server] = useState(() => createStoryMapServer());
  const store = useStoryStore({
    account: {
      ...accountInitialState,
      hasToken: true,
      currentUser: { fetching: false, data: server.user },
    },
  } as unknown as Partial<AppState>);
  setApiFixtures(server.handlers);

  useEffect(() => {
    window.__storyMapServer = server;
    return () => {
      if (window.__storyMapServer === server) {
        delete window.__storyMapServer;
      }
    };
  }, [server]);

  return (
    <AppWrappers
      store={store}
      theme={theme}
      permissionsRules={rules}
      router={MemoryRouter}
      routerProps={{ initialEntries: ['/tools/story-maps/new'] }}
    >
      <FlowReadiness />
      <Routes>
        <Route path="/tools/story-maps/new" element={<StoryMapNew />} />
        <Route
          path="/tools/story-maps/:storyMapId/:slug/edit"
          element={<StoryMapUpdate />}
        />
      </Routes>
    </AppWrappers>
  );
};

export const Flow = StoryMapUpdateFlow;
