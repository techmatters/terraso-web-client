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

/** @import { ChapterConfig, StoryMapConfig, Transition } from 'terraso-web-client/storyMap/storyMapTypes' */

import _ from 'lodash/fp';
import {
  extractAccountMembership,
  extractMembershipInfo,
} from 'terraso-client-shared/collaboration/membershipsUtils';

import { STORY_MAP_TITLE_ID } from 'terraso-web-client/storyMap/storyMapConstants';
import { getMediaSource } from 'terraso-web-client/storyMap/storyMapMediaUtils';

import { REACT_APP_BASE_URL } from 'terraso-web-client/config';

export const chapterHasVisualMedia = chapter => {
  const { mediaItems } = normalizeChapterMedia(chapter);
  return mediaItems.some(media =>
    ['image', 'video', 'embedded'].some(type => media.type.startsWith(type))
  );
};

export const isChapterEmpty = chapter => {
  const { title, description, mediaItems } = normalizeChapterMedia(chapter);
  return _.isEmpty(title) && _.isEmpty(description) && _.isEmpty(mediaItems);
};

export const normalizeChapterMedia = chapter => {
  const { media, ...rest } = chapter;
  return {
    ...rest,
    mediaItems: chapter.mediaItems ?? (media ? [media] : []),
    mediaPresentation: chapter.mediaPresentation ?? 'carousel',
  };
};

export const getStoryMapMediaContentIds = config =>
  new Set(
    [
      config?.featuredImage?.contentId,
      ...(config?.chapters ?? []).flatMap(chapter =>
        normalizeChapterMedia(chapter).mediaItems.map(item => item.contentId)
      ),
    ].filter(Boolean)
  );

export const STORY_MAP_FALLBACK_IMAGE = '/storyMap/terraso-story-maps-img.jpg';

const getStoryMapCoverMedia = config => {
  if (config?.featuredImage?.signedUrl) {
    return config.featuredImage;
  }

  for (const chapter of config?.chapters ?? []) {
    const image = normalizeChapterMedia(chapter).mediaItems.find(
      media => media.type?.startsWith('image') && getMediaSource(media)
    );
    if (image) {
      return image;
    }
  }

  return null;
};

export const getStoryMapImage = config => {
  const media = getStoryMapCoverMedia(config);
  return media ? getMediaSource(media) : STORY_MAP_FALLBACK_IMAGE;
};

export const getStoryMapImageAlt = (config, title) => {
  const media = getStoryMapCoverMedia(config);
  return media?.altText || media?.description || title;
};

export const normalizeStoryMapConfig = config =>
  config
    ? {
        ...config,
        ...(config.chapters && {
          chapters: config.chapters.map(normalizeChapterMedia),
        }),
      }
    : config;

export const generateStoryMapUrl = storyMap => {
  const { storyMapId, slug } = storyMap;
  return `/tools/story-maps/${storyMapId}/${slug}`;
};

// Empty-slug legacy maps already end in '/', so edit/embed need no extra separator.
const generateStoryMapSubpath = (storyMap, suffix) => {
  const url = generateStoryMapUrl(storyMap);
  return `${url}${storyMap.slug === '' ? '' : '/'}${suffix}`;
};

export const generateStoryMapEmbedUrl = storyMap =>
  `${REACT_APP_BASE_URL}${generateStoryMapSubpath(storyMap, 'embed')}`;

export const generateStoryMapEditUrl = storyMap =>
  generateStoryMapSubpath(storyMap, 'edit');

export const isStoryMapPublished = storyMap => Boolean(storyMap?.publishedAt);

export const getStoryMapStatusLabel = (storyMap, t) =>
  isStoryMapPublished(storyMap)
    ? t('storyMap.form_status_published')
    : t('storyMap.form_status_draft');

export const parseStoryMapConfiguration = configuration => {
  if (!configuration) {
    return null;
  }

  if (typeof configuration === 'object') {
    return configuration;
  }

  try {
    return JSON.parse(configuration);
  } catch {
    return null;
  }
};

export const getStoryMapConfig = storyMap =>
  normalizeStoryMapConfig(
    storyMap?.config || parseStoryMapConfiguration(storyMap?.configuration)
  );

export const compareStoryMapsByUpdatedAt = (left, right) =>
  new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();

export const extractStoryMap = storyMap => ({
  ..._.omit(['membershipList'], storyMap),
  config: getStoryMapConfig(storyMap),
  accountMembership: extractAccountMembership(storyMap.membershipList),
  membershipInfo: extractMembershipInfo(storyMap.membershipList),
});

/**
 * @param {{ config: StoryMapConfig, id: string }} options
 * @returns {ChapterConfig | Transition | undefined}
 */
export const getTransition = ({ config, id }) => {
  const isTitle = id === STORY_MAP_TITLE_ID;
  if (isTitle) {
    return config.titleTransition;
  }
  const chapterIndex = config.chapters.findIndex(chapter => chapter.id === id);
  const chapter = config.chapters[chapterIndex];
  return chapter;
};
