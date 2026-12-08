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

// Browser-side registry of live mapbox maps. Stories that render the map
// themselves (StoryMap, LandscapeView, LandscapeList, Visualization) cannot
// reach `<MapReady>` because that has to be a child of `<Map>`, so `shot()`
// instead waits for every map registered here to go idle.
//
// The real `Map` class is replaced with a Proxy rather than a subclass: the
// trap constructs the original class and registers the resulting instance, so
// mapbox internals (private fields, statics, `instanceof`) are untouched.

import type { ScreenshotRegressionTestMapHandle } from './mapTypes';

import mapboxgl from 'terraso-web-client/gis/mapbox';

const maps = new Set<ScreenshotRegressionTestMapHandle>();

export const installMapRegistry = () => {
  if (window.__screenshotRegressionTestMaps === maps) {
    return;
  }

  const OriginalMap = mapboxgl.Map;

  const RegistryMap = new Proxy(OriginalMap, {
    construct(target, args) {
      const map = Reflect.construct(
        target,
        args
      ) as ScreenshotRegressionTestMapHandle;
      maps.add(map);

      const remove = map.remove.bind(map);
      map.remove = () => {
        maps.delete(map);
        return remove();
      };

      return map;
    },
  });

  mapboxgl.Map = RegistryMap;
  window.__screenshotRegressionTestMaps = maps;
};

/** Drops references from a previous story before a new one is rendered. */
export const clearMapRegistry = () => {
  maps.clear();
};
