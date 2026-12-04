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

// Story map editor. Story id: `story-map-editor/Editor`.
// Desktop only: `playwright.visual.config.ts` ignores the editor spec on the
// mobile project (the app replaces the form with a small-screen preview).

import { useVisualReady } from '../fixtures/ready';
import { defineScenarios, useStoryStore } from '../fixtures/scenario';
import { LngLat } from 'mapbox-gl';
import { Descendant } from 'slate';
import {
  createTestStoryMap,
  createTestStoryMapConfig,
} from 'terraso-web-client/tests/data/storyMap';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';
import StoryMapForm from 'terraso-web-client/storyMap/components/StoryMapForm/index';
import { StoryMapConfigContextProvider } from 'terraso-web-client/storyMap/components/StoryMapForm/storyMapConfigContext';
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

const TITLE_LOCATION = position([-79.4, -1.6], 6, [-81, -3.5, -77.5, 0]);

type ChapterOverrides = Partial<Omit<ChapterConfig, 'description'>> & {
  description?: Descendant[];
};

const chapter = (overrides: ChapterOverrides): ChapterConfig =>
  ({
    id: 'chapter',
    title: '',
    description: text(''),
    alignment: 'left',
    mediaItems: [],
    mediaPresentation: 'carousel',
    ...overrides,
  }) as unknown as ChapterConfig;

const DEFAULT_CHAPTERS: ChapterConfig[] = [
  chapter({
    id: 'chapter-one',
    title: 'Chapter One',
    description: text(
      'A short chapter description that shows the rich text editor in the chapter form.'
    ),
    alignment: 'left',
    location: position([-79.3, -2.0], 7, [-80.2, -3, -78.4, -1]),
  }),
  chapter({
    id: 'chapter-two',
    title: 'Chapter Two',
    description: text(
      'This chapter carries an image so the media preview and its controls are visible.'
    ),
    alignment: 'right',
    mediaItems: [
      {
        id: 'chapter-two-image',
        type: 'image/jpeg',
        signedUrl: '/landscape/urban.jpg',
        title: 'Urban landscape',
        altText: 'An aerial view of an urban landscape',
      },
    ],
    location: position([-78.6, -0.4], 9, [-79, -0.8, -78.2, 0]),
  }),
  chapter({
    id: 'chapter-three',
    title: 'Chapter Three',
    description: text('A final text-only chapter.'),
    alignment: 'center',
  }),
];

const LONG_DESCRIPTION = [
  'Long chapter copy is here to exercise wrapping, card height and scrolling in the editor. ',
  'It keeps going for a few more sentences so the chapter form is taller than the viewport on both desktop and mobile. ',
  'The map camera should settle on the chapter location before the screenshot is taken, even when the text pushes the layout around.',
].join('');

const LONG_CHAPTERS: ChapterConfig[] = [
  chapter({
    id: 'chapter-long',
    title: 'A very long chapter title that should wrap across the form card',
    description: text(LONG_DESCRIPTION),
    alignment: 'left',
    location: TITLE_LOCATION,
  }),
];

const makeConfig = (
  title: string,
  subtitle: string,
  chapters: ChapterConfig[]
): StoryMapConfig => ({
  ...createTestStoryMapConfig(),
  style: '/map/style.json',
  themeId: 'theme-2',
  title,
  subtitle,
  byline: 'By the Terraso team',
  chapters,
  titleTransition: { location: TITLE_LOCATION },
});

type Props = { scenario?: 'default' | 'long-content' | 'no-chapters' };

const SCENARIOS = defineScenarios<Props>({
  default: { props: { scenario: 'default' } },
  'long-content': { props: { scenario: 'long-content' } },
  'no-chapters': { props: { scenario: 'no-chapters' } },
});

const CONFIGS: Record<NonNullable<Props['scenario']>, StoryMapConfig> = {
  default: makeConfig('Test Story Map', 'Test Subtitle', DEFAULT_CHAPTERS),
  'long-content': makeConfig(
    'A very long story map title that wraps in the editor header and title form',
    'A subtitle that is also deliberately long so the title form grows beyond the usual card height',
    LONG_CHAPTERS
  ),
  'no-chapters': makeConfig(
    'Story Map Without Chapters',
    'The sidebar only lists the title',
    []
  ),
};

// `StoryMapForm`/`RightSidebar` expect the normalised form story map
// (top-level `memberships`), not the GraphQL node that still has
// `membershipList`.
const STORY_MAP = { ...createTestStoryMap(), memberships: [] };

const noop = () => Promise.resolve();

const StoryMapEditor = ({ scenario = 'default' }: Props) => {
  const store = useStoryStore();
  const current = SCENARIOS[scenario] ?? SCENARIOS.default;
  const config = CONFIGS[current.props?.scenario ?? 'default'];

  useVisualReady();

  return (
    <AppWrappers store={store} theme={theme} permissionsRules={rules}>
      <StoryMapConfigContextProvider baseConfig={config} storyMap={STORY_MAP}>
        <StoryMapForm
          onPublish={noop}
          onSaveDraft={noop}
          autoSaveDebounce={60_000}
        />
      </StoryMapConfigContextProvider>
    </AppWrappers>
  );
};

export const Editor = StoryMapEditor;
