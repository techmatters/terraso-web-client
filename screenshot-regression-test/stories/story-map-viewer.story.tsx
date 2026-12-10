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

// Public story map viewer. Story id: `story-map-viewer/Viewer`.
//
// `StoryMap` builds its own `<Map>`, so it cannot render `<MapReady>`; `shot()`
// waits for the `[data-map-idle]` signal the map publishes instead.

import { useMemo } from 'react';
import { useVisualReady } from '../fixtures/ready';
import { useStoryStore } from '../fixtures/scenario';
import {
  GLOBE_AFRICA_LOCATION,
  GLOBE_ANDES_LOCATION,
  GLOBE_TITLE_LOCATION,
} from './story-map-globe';
import { MemoryRouter } from 'react-router';
import { Descendant } from 'slate';
import { createTestStoryMapConfig } from 'terraso-web-client/tests/data/storyMap';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';
import StoryMap from 'terraso-web-client/storyMap/components/StoryMap';
import {
  ChapterConfig,
  StoryMapConfig,
} from 'terraso-web-client/storyMap/storyMapTypes';

import theme from 'terraso-web-client/theme';

const text = (value: string): Descendant[] => [
  {
    type: 'paragraph',
    children: [{ text: value }],
  } as Descendant,
];

const CHAPTERS = [
  {
    id: 'chapter-andes',
    title: 'A landscape shaped by people',
    description: text(
      'High in the Andes, farming families have tended these slopes for generations.'
    ),
    alignment: 'left',
    mediaItems: [],
    mediaPresentation: 'carousel',
    location: GLOBE_ANDES_LOCATION,
  },
  {
    id: 'chapter-city',
    title: 'Where the city meets the watershed',
    description: text(
      'Urban growth upstream changes how water reaches the valley below.'
    ),
    alignment: 'right',
    mediaItems: [
      {
        id: 'chapter-city-image',
        type: 'image/jpeg',
        signedUrl: '/landscape/urban.jpg',
        title: 'Urban landscape',
        altText: 'An aerial view of an urban landscape',
      },
    ],
    mediaPresentation: 'carousel',
    location: GLOBE_AFRICA_LOCATION,
  },
  {
    id: 'chapter-close',
    title: 'A shared story',
    description: text(
      'Communities, researchers and local governments are building a shared picture of change.'
    ),
    alignment: 'center',
    mediaItems: [],
    mediaPresentation: 'carousel',
  },
] as unknown as ChapterConfig[];

// Module-scoped so the map camera and chapter props keep their identity.
const CONFIG: StoryMapConfig = {
  ...createTestStoryMapConfig(),
  projection: 'globe',
  style: '/map/style.json',
  themeId: 'theme-2',
  title: 'Stories from the Andes',
  subtitle: 'A screenshot regression test story map',
  byline: 'By the Terraso team',
  titleTransition: {
    location: GLOBE_TITLE_LOCATION,
  },
  chapters: CHAPTERS,
};

const NO_CHAPTERS: ChapterConfig[] = [];

const StoryMapViewer = ({
  chapters = CHAPTERS,
}: {
  chapters?: ChapterConfig[];
}) => {
  const store = useStoryStore();
  useVisualReady();
  const config = useMemo(() => ({ ...CONFIG, chapters }), [chapters]);

  return (
    <AppWrappers
      store={store}
      theme={theme}
      permissionsRules={rules}
      router={MemoryRouter}
      routerProps={{ initialEntries: ['/'] }}
    >
      <StoryMap config={config} />
    </AppWrappers>
  );
};

export const Viewer = StoryMapViewer;

// Title-only story map (added on this branch to demo the "New" report state).
export const TitleOnly = () => <StoryMapViewer chapters={NO_CHAPTERS} />;
