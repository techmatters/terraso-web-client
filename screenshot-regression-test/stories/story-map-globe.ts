// Shared globe camera for the screenshot story maps. The bounds are deliberately
// much wider than the story's content so `fitBounds` keeps the globe at a low
// zoom instead of cropping the curvature away.
import { LngLat } from 'mapbox-gl';

import {
  MapBounds,
  MapPosition,
} from 'terraso-web-client/storyMap/storyMapTypes';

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

export const GLOBE_TITLE_LOCATION = position([0, 0], 2.8, [-68, -30, 68, 30]);

export const GLOBE_ANDES_LOCATION = position(
  [-60, -10],
  2.8,
  [-100, -40, -20, 20]
);

export const GLOBE_AFRICA_LOCATION = position([20, 0], 2.8, [-20, -30, 60, 30]);
