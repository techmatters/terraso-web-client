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
// `StoryMap` builds its own `<Map>`, so it cannot render `<MapReady>`; the
// gallery's map registry + `shot()` wait for the map to settle instead.

import { useVisualReady } from '../fixtures/ready';
import { useStoryStore } from '../fixtures/scenario';
import { LngLat } from 'mapbox-gl';
import { Descendant } from 'slate';
import { createTestStoryMapConfig } from 'terraso-web-client/tests/data/storyMap';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';
import StoryMap from 'terraso-web-client/storyMap/components/StoryMap';
import {
  ChapterConfig,
  MapBounds,
  MapPosition,
  StoryMapConfig,
} from 'terraso-web-client/storyMap/storyMapTypes';

import theme from 'terraso-web-client/theme';

const text = (value: string): Descendant[] => [
  {
    type: 'paragraph',
    children: [{ text: value }],
  } as Descendant,
];

const position = (
  center: [number, number],
  zoom: number,
  bounds: MapBounds
): MapPosition => ({
  center: new LngLat(...center),
  zoom,
  pitch: 0,
  bearing: 0,
  bounds,
});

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
    location: position([-79.2, -2.1], 7, [-80.2, -3.1, -78.2, -1.1]),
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
    location: position([-78.5, -0.2], 10, [-78.9, -0.5, -78.1, 0.1]),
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
  style: '/map/style.json',
  themeId: 'theme-2',
  title: 'Stories from the Andes',
  subtitle: 'A visual regression story map',
  byline: 'By the Terraso team',
  titleTransition: {
    location: position([-79.4, -1.6], 6, [-81, -3.5, -77.5, 0]),
  },
  chapters: CHAPTERS,
};

const StoryMapViewer = () => {
  const store = useStoryStore();
  useVisualReady();

  return (
    <AppWrappers store={store} theme={theme} permissionsRules={rules}>
      <StoryMap config={CONFIG} />
    </AppWrappers>
  );
};

export const Viewer = StoryMapViewer;
