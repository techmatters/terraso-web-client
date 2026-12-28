/*
 * Copyright © 2025 Technology Matters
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

import type { GeoJSON } from 'geojson';
import { LngLat } from 'mapbox-gl';
import { Descendant } from 'slate';
import type {
  DataEntryNode,
  VisualizationConfigNode,
} from 'terraso-web-client/terrasoApi/shared/graphqlSchema/graphql';

import type { MapPadding } from 'terraso-web-client/storyMap/mapPaddingMath';

export type VisualizeConfig = {
  shape: 'circle' | 'square' | 'hexagon' | 'triangle';
  opacity: number;
  size: number;
  color: string;
};

export type MapLayerConfig = VisualizationConfigNode & {
  ownerType: 'StoryMapNode' | 'GroupNode' | 'LandscapeNode';
};

export type MapViewport = { width: number; height: number };

export type MapPosition = {
  center: LngLat;
  bearing: number;
  pitch: number;
  zoom: number;
  bounds?: MapBounds;
  /** CSS-pixel size of the editor map when this camera was saved. */
  viewport?: MapViewport;
};

export type CameraTarget = {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
};

export type ResolvedCamera = {
  target: CameraTarget;
  padding: MapPadding;
};

export type LayerConfig = {
  layer: string;
  opacity: number;
  duration?: number;
};

export type Transition = {
  location: MapPosition & { duration?: number };
  rotateAnimation?: boolean;
  mapAnimation?: 'flyTo' | 'easeTo';
  onChapterEnter?: LayerConfig[];
  onChapterExit?: LayerConfig[];
};

export type ChapterAlignment = 'left' | 'right' | 'center';

/**
 * swLng, swLat, neLng, neLat
 */
export type MapBounds = [number, number, number, number];

export type ChapterMedia = {
  /** Matches a media-collection node's collectionId; absent for header media. */
  inlineCollectionId?: string | null;
  id?: string;
  contentId?: string;
  filename?: string;
  type: string;
  url?: string;
  signedUrl?: string;
  source?: string;
  title?: string;
  altText?: string;
  crop?: {
    position: { x: number; y: number };
    scale: number;
  };
};

export type ChapterConfig = {
  id: string;
  title: string;
  description: Descendant;
  alignment: ChapterAlignment;
  mediaItems: ChapterMedia[];
  mediaPresentation: 'carousel' | 'gallery';
  /**
   * @deprecated Legacy persisted field. `normalizeChapterMedia` converts it to
   * `mediaItems`; use `mediaItems` for new writes.
   */
  media?: ChapterMedia;
} & Transition;

export type StoryMapThemeId =
  | 'theme-1'
  | 'theme-2'
  | 'theme-3'
  | 'theme-4'
  | 'theme-5'
  | 'theme-6'
  | 'theme-7'
  | 'theme-8';

export type StoryMapConfig = {
  style: string;
  themeId: StoryMapThemeId;
  showMarkers: boolean;
  use3dTerrain: boolean;
  title: string;
  subtitle: string;
  byline: string;
  chapters: ChapterConfig[];
  titleTransition?: Transition;
  projection?: string;
  dataLayers?: Record<string, MapLayerConfig>;
};

export type VisualizationConfigForm = {
  selectedFile: DataEntryNode | undefined;
  visualizeConfig: VisualizeConfig;
  annotateConfig: {
    dataPoints: [];
    mapTitle?: string;
  };
  datasetConfig?: {
    latitude: number;
    longitude: number;
  };
};
