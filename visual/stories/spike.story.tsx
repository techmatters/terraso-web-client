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

// Phase 0 spike: a map-heavy story with no backend.
// Story id: `spike/Map`.

import { useEffect } from 'react';
import { createStore } from 'terraso-web-client/terrasoApi/store';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';
import GeoJsonSource from 'terraso-web-client/gis/components/GeoJsonSource';
import Layer from 'terraso-web-client/gis/components/Layer';
import AppMap, { useMap } from 'terraso-web-client/gis/components/Map';

import theme from 'terraso-web-client/theme';

const store = createStore();

// ------------------------------------------------------------------ data

const COUNTRY = {
  type: 'Feature',
  properties: { label: 'Region' },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-109.05, 41.0],
        [-102.05, 41.0],
        [-102.05, 37.0],
        [-109.05, 37.0],
        [-109.05, 41.0],
      ],
    ],
  },
};

const PLACES = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { label: 'Denver' },
      geometry: { type: 'Point', coordinates: [-104.99, 39.74] },
    },
    {
      type: 'Feature',
      properties: { label: 'Chicago' },
      geometry: { type: 'Point', coordinates: [-87.63, 41.88] },
    },
    {
      type: 'Feature',
      properties: { label: 'Austin' },
      geometry: { type: 'Point', coordinates: [-97.74, 30.27] },
    },
  ],
};

const REGION_LAYER = {
  type: 'fill',
  source: 'spike-region-data',
  paint: {
    'fill-color': '#028843',
    'fill-opacity': 0.35,
    'fill-outline-color': '#028843',
  },
};

const PLACES_LAYER = {
  type: 'circle',
  source: 'spike-places-data',
  paint: {
    'circle-color': '#d32f2f',
    'circle-radius': 7,
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 2,
  },
};

// Exercises glyph loading: text-font must match the intercepted glyph stack.
const LABELS_LAYER = {
  type: 'symbol',
  source: 'spike-places-data',
  layout: {
    'text-field': ['get', 'label'],
    'text-font': ['Noto Sans Regular'],
    'text-size': 14,
    'text-anchor': 'top',
    'text-offset': [0, 0.8],
    'text-allow-overlap': true,
  },
  paint: {
    'text-color': '#00344d',
    'text-halo-color': '#ffffff',
    'text-halo-width': 1.5,
  },
};

// ---------------------------------------------------------------- ready

const REQUIRED_LAYERS = ['spike-region', 'spike-places', 'spike-labels'];

const MapReady = () => {
  // Must be rendered as a child of <Map> so the map context is available.
  const { map } = useMap();

  useEffect(() => {
    if (!map) {
      return undefined;
    }

    let finished = false;
    let attempts = 0;

    const isReady = () => {
      try {
        return (
          !!map.getStyle() &&
          map.isStyleLoaded() &&
          REQUIRED_LAYERS.every(id => !!map.getLayer(id))
        );
      } catch {
        return false;
      }
    };

    const onIdle = () => {
      if (finished) {
        return;
      }
      if (isReady()) {
        finished = true;
        document.fonts.ready.then(() => {
          document.documentElement.dataset.visualReady = 'true';
        });
        return;
      }
      attempts += 1;
      if (attempts > 300) {
        // Surfaces as a test timeout with a readable message.
        console.error('[visual] map did not become ready', REQUIRED_LAYERS);
        return;
      }
      map.triggerRepaint();
    };

    map.on('idle', onIdle);
    // 'idle' may have fired before this effect ran.
    onIdle();

    return () => {
      finished = true;
      map.off('idle', onIdle);
    };
  }, [map]);

  return null;
};

// ---------------------------------------------------------------- story

const SpikeMap = (props: Record<string, unknown>) => (
  <AppWrappers store={store} theme={theme} permissionsRules={rules}>
    <AppMap
      {...props}
      mapStyle="/map/style.json"
      projection="mercator"
      center={[-100, 40]}
      zoom={4}
      interactive={false}
      disableElevation
      attributionControl={false}
      height="100%"
      width="100%"
      sx={{
        position: 'fixed',
        inset: 0,
        // No mapbox tiles are used, so drop the logo control.
        '& .mapboxgl-ctrl-logo': { display: 'none' },
      }}
    >
      <GeoJsonSource id="spike-region-data" geoJson={COUNTRY} />
      <GeoJsonSource id="spike-places-data" geoJson={PLACES} />
      <Layer id="spike-region" layer={REGION_LAYER} />
      <Layer id="spike-places" layer={PLACES_LAYER} />
      <Layer id="spike-labels" layer={LABELS_LAYER} />
      <MapReady />
    </AppMap>
  </AppWrappers>
);

export const Map = SpikeMap;
