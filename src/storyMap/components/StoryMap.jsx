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

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import _ from 'lodash/fp';
import { useTranslation } from 'react-i18next';
import { Box, useMediaQuery } from '@mui/material';

import RichTextEditor from 'terraso-web-client/common/components/RichTextEditor/index';
import mapboxgl from 'terraso-web-client/gis/mapbox';
import useActiveStep from 'terraso-web-client/storyMap/components/useActiveStep';
import {
  getChapterCard,
  measureMapPadding,
  NO_PADDING,
  paddingEqual,
} from 'terraso-web-client/storyMap/mapPaddingMath';
import {
  getDefaultTitleLocation,
  startTransition,
} from 'terraso-web-client/storyMap/mapUtils';
import {
  ALIGNMENTS,
  STORY_MAP_TITLE_ID,
} from 'terraso-web-client/storyMap/storyMapConstants';
import {
  chapterHeaderMediaItems,
  inlineCollectionItems,
} from 'terraso-web-client/storyMap/storyMapInlineMedia';
import { chapterHasVisualMedia } from 'terraso-web-client/storyMap/storyMapUtils';

import { MAPBOX_ACCESS_TOKEN } from 'terraso-web-client/config';

import 'terraso-web-client/storyMap/components/StoryMap.css';

import { FullscreenButton } from 'terraso-web-client/gis/components/FullscreenControl';
import Map, { useMap } from 'terraso-web-client/gis/components/Map';
import { StoryMapLayer } from 'terraso-web-client/storyMap/components/StoryMapLayer';
import {
  CarouselPresentation,
  GalleryPresentation,
} from 'terraso-web-client/storyMap/components/StoryMapMedia';
import StoryMapOutline from 'terraso-web-client/storyMap/components/StoryMapOutline';
import { isGalleryPresentation } from 'terraso-web-client/storyMap/storyMapMediaUtils';
import {
  getStoryMapThemeCssVariables,
  getStoryMapThemeOption,
} from 'terraso-web-client/storyMap/storyMapThemeUtils';
import { normalizeChapterMedia } from 'terraso-web-client/storyMap/storyMapUtils';

import theme from 'terraso-web-client/theme';

mapboxgl.accessToken = MAPBOX_ACCESS_TOKEN;

const isInlineMediaElement = element => element.type === 'media-collection';

const ChapterDescription = ({ record, active, themeId }) => {
  const renderInlineMedia = useCallback(
    ({ attributes, children, element }) => {
      if (!isInlineMediaElement(element)) {
        return null;
      }
      const items = inlineCollectionItems(record, element.collectionId);
      const InlinePresentation = isGalleryPresentation(
        element.presentation,
        items.length
      )
        ? GalleryPresentation
        : CarouselPresentation;
      return (
        <Box {...attributes} contentEditable={false}>
          {children}
          {items.length > 0 && (
            <InlinePresentation
              items={items}
              active={active}
              theme={getStoryMapThemeOption(themeId)}
            />
          )}
        </Box>
      );
    },
    [active, record, themeId]
  );

  return (
    <RichTextEditor
      value={record.description}
      editable={false}
      isCustomVoidElement={isInlineMediaElement}
      renderCustomElement={renderInlineMedia}
    />
  );
};

const Chapter = ({ record, active, themeId }) => {
  const { t } = useTranslation();
  const { mediaPresentation } = normalizeChapterMedia(record);
  const mediaItems = chapterHeaderMediaItems(record);
  const Presentation = isGalleryPresentation(
    mediaPresentation,
    mediaItems.length
  )
    ? GalleryPresentation
    : CarouselPresentation;
  const className = [
    'step-container',
    ALIGNMENTS[record.alignment] || 'centered',
    ...(record.hidden ? ['hidden'] : []),
  ].join(' ');

  const hasVisualMedia = chapterHasVisualMedia(record);
  return (
    <Box
      component="section"
      data-active={active ? 'true' : 'false'}
      aria-label={t('storyMap.view_chapter_label', { title: record.title })}
      className={className}
      sx={({ breakpoints }) => ({
        [breakpoints.not('xs')]: { opacity: active ? 0.99 : 0.25 },
      })}
    >
      <Box
        className="story-theme step-content"
        sx={{
          width: hasVisualMedia ? '50vw' : 'auto',
        }}
      >
        {record.title && (
          <h3 id={`title-${record.id}`} className="title">
            {record.title}
          </h3>
        )}
        {mediaItems.length > 0 && (
          <Presentation
            items={mediaItems}
            active={active}
            theme={getStoryMapThemeOption(themeId)}
          />
        )}
        {record.description && (
          <ChapterDescription
            record={record}
            active={active}
            themeId={themeId}
          />
        )}
      </Box>
    </Box>
  );
};

const Title = props => {
  const { t } = useTranslation();
  const { config, active } = props;

  if (!config.title) {
    return null;
  }

  const scrollTo = id => {
    const element = document.getElementById(id);
    element?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const onOutlineItemClick = id => event => {
    event.preventDefault();
    scrollTo(id);
  };

  const chapters = config.chapters.map((chapter, index) => ({
    chapter,
    index,
  }));
  return (
    <Box
      component="section"
      data-active={active ? 'true' : 'false'}
      aria-label={t('storyMap.view_title_label', { title: config.title })}
      className="step-container title fully"
      sx={({ breakpoints }) => ({
        [breakpoints.not('xs')]: { opacity: active ? 0.99 : 0.25 },
      })}
    >
      <Box className="story-theme step-content">
        <h1 id="story-view-title-id">{config.title}</h1>
        {config.subtitle && <h2>{config.subtitle}</h2>}
        {config.byline && <p>{config.byline}</p>}
        <StoryMapOutline
          chapters={chapters}
          onChapterClick={onOutlineItemClick}
        />
      </Box>
    </Box>
  );
};

const MapTransitionController = ({ config, currentChapter, layerRevision }) => {
  const isMobile = useMediaQuery(theme.breakpoints.only('xs'));
  const { map, mapDimensions } = useMap();
  const mapContainer = map?.getContainer();

  const alignment = useMemo(
    () =>
      config.chapters.find(chapter => chapter.id === currentChapter)?.alignment,
    [config.chapters, currentChapter]
  );

  // Bumped only when the measured padding actually changes, so a card that
  // grows vertically does not restart the camera transition.
  const [paddingRevision, setPaddingRevision] = useState(0);
  const lastPadding = useRef(NO_PADDING);

  useEffect(() => {
    if (!mapContainer) {
      return;
    }

    const measure = () => {
      const next = measureMapPadding({
        mapContainer,
        chapterId: currentChapter,
        alignment,
        isMobile,
      });
      if (paddingEqual(lastPadding.current, next)) {
        return;
      }
      lastPadding.current = next;
      setPaddingRevision(revision => revision + 1);
    };

    const card = getChapterCard(currentChapter, alignment, isMobile);
    if (!card || typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(measure);
    observer.observe(card);

    return () => observer.disconnect();
  }, [mapContainer, currentChapter, alignment, isMobile]);

  useEffect(() => {
    if (!mapDimensions || !mapContainer) {
      return;
    }
    // Measured inline so the first transition for a chapter already uses the
    // right padding instead of replaying it with the previous chapter's value.
    const padding = measureMapPadding({
      mapContainer,
      chapterId: currentChapter,
      alignment,
      isMobile,
    });
    lastPadding.current = padding;
    startTransition(map, {
      config,
      chapterId: currentChapter,
      mapDimensions,
      padding,
      alignment: isMobile ? 'center' : alignment,
    });
  }, [
    map,
    mapContainer,
    config,
    mapDimensions,
    currentChapter,
    alignment,
    isMobile,
    paddingRevision,
    layerRevision,
  ]);

  return null;
};

// the basic state machine here is:
// MapTransitionController calls startTransition (which moves the map).
// this is a cheap and idempotent operation, so we call it liberally.
// it's called in a useEffect, which depends on:
//   - the story map's config, to pick up chapter alignment changes
//   - the current chapter, which is a piece of state updated by an IntersectionObserver hook
//   - the map padding (the strip of the map covered by the active chapter card),
//     which is zero on mobile and when the chapter is centered
//   - the map dimensions, so we readjust when the map's size changes
const StoryMap = props => {
  const { t } = useTranslation();
  const {
    config,
    onStepChange,
    ChapterComponent = Chapter,
    TitleComponent = Title,
    onReady,
    chaptersFilter,
    isContained = false,
  } = props;

  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [layerRevision, setLayerRevision] = useState(0);
  const isMobile = useMediaQuery(theme.breakpoints.only('xs'));
  const containerRef = useRef();

  const onLayerAdded = useCallback(() => {
    setLayerRevision(revision => revision + 1);
  }, []);

  const { activeId, registerStep } = useActiveStep({
    scrollRoot: isContained ? containerRef : null,
    onStepChange,
    onReady,
  });

  const currentChapter = activeId ?? STORY_MAP_TITLE_ID;

  const initialLocation = useMemo(
    () => getDefaultTitleLocation(config),
    [config]
  );

  const filteredChapters = useMemo(() => {
    if (!chaptersFilter) {
      return config.chapters;
    }
    return config.chapters.filter(chaptersFilter);
  }, [config.chapters, chaptersFilter]);

  const storyMapThemeStyles = useMemo(
    () => getStoryMapThemeCssVariables(config),
    [config]
  );

  return (
    <Box
      ref={containerRef}
      component="section"
      aria-label={t('storyMap.view_map_label')}
      // we're using container queries here because of the CSS quirk that
      // margin-top: -100% refers to the ancestor's _width_, not height
      sx={
        isContained
          ? {
              ...storyMapThemeStyles,
              height: '100%',
              overflowY: 'auto',
              containerType: 'size',
            }
          : storyMapThemeStyles
      }
    >
      <Box
        // this box displays specifically when the map is full screen, to take up
        // the space the map used to be taking to maintain scroll position
        sx={({ breakpoints }) => ({
          display: 'none',
          [breakpoints.only('xs')]: isMapFullscreen
            ? { display: 'block', height: '33vh' }
            : {},
        })}
      />
      <Map
        id="map"
        interactive={isMobile && isMapFullscreen}
        mapStyle={config.style}
        projection={config.projection}
        zoom={1}
        initialLocation={initialLocation}
        sx={({ breakpoints }) => ({
          width: '100%',
          [breakpoints.not('xs')]: {
            position: 'sticky',
            top: 0,
            height: '100cqh',
          },
          [breakpoints.only('xs')]: isMapFullscreen
            ? isContained
              ? {
                  // preview/embed: keep the map bounded to the size
                  // container. fixed positioning is viewport-anchored even
                  // inside the container (container-type doesn't establish
                  // a containing block for fixed elements), so the bound
                  // must come from the unit: 100cqh resolves to the
                  // container's height. horizontal placement stays at its
                  // static position so the map keeps to its pane
                  position: 'fixed',
                  bottom: 0,
                  height: '100cqh',
                  zIndex: 4,
                }
              : {
                  // no size container (public viewer): cover the visible
                  // viewport exactly. 100cqh falls back to 100svh here,
                  // which doesn't track mobile browser chrome, so a
                  // bottom-anchored map falls short at the top when the
                  // browser toolbar is collapsed and chapter content shows
                  // through the gap; stretching between top and bottom
                  // always matches the visible area
                  position: 'fixed',
                  top: 0,
                  bottom: 0,
                  height: 'auto',
                  zIndex: 4,
                }
            : { position: 'sticky', top: 0, height: '33vh', zIndex: 4 },
        })}
      >
        <FullscreenButton
          isFullscreen={isMapFullscreen}
          onToggle={() => setIsMapFullscreen(prev => !prev)}
        />

        {!_.isEmpty(config.dataLayers) &&
          Object.values(config.dataLayers).map(dataLayerConfig => (
            <StoryMapLayer
              key={dataLayerConfig.id}
              config={dataLayerConfig}
              changeBounds={false}
              opacity={0}
              onLayerAdded={onLayerAdded}
            />
          ))}

        <MapTransitionController
          // NOTE: the MapTransitionController unfortunately must come AFTER any map layers
          // due to timing of the react render lifecycle and imperative mapbox events.
          // hopefully this will be less janky in the future.
          config={config}
          currentChapter={currentChapter}
          layerRevision={layerRevision}
        />
      </Map>
      <Box
        sx={({ breakpoints }) => ({
          [breakpoints.not('xs')]: { marginTop: '-100cqh' },
        })}
        component="section"
        aria-label={t('storyMap.view_chapters_label')}
        id="features"
        className={ALIGNMENTS[config.alignment]}
      >
        <div ref={registerStep} id={STORY_MAP_TITLE_ID}>
          <TitleComponent
            config={config}
            active={currentChapter === STORY_MAP_TITLE_ID}
          />
        </div>
        {filteredChapters.map(chapter => (
          <div key={chapter.id} ref={registerStep} id={chapter.id}>
            <ChapterComponent
              themeId={config.themeId}
              record={chapter}
              active={currentChapter === chapter.id}
            />
          </div>
        ))}
      </Box>
      {config.footer && (
        <Box id="footer" className="story-theme">
          <p>{config.footer}</p>
        </Box>
      )}
    </Box>
  );
};

export default StoryMap;
