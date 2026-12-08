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

// Data visualization map. Story id: `visualization/Visualization`.
//
// `Visualization` has no props for its data: it reads
// `VisualizationContext`, so the story feeds it the same spreadsheet-shaped
// `fileContext` + config shape as `Visualization.test.jsx`, with coordinates
// inside the configured viewport so the marker layer is visible.

import { useVisualReady } from '../fixtures/ready';
import { useStoryStore } from '../fixtures/scenario';
import * as SheetsJs from 'xlsx';
import { Typography } from '@mui/material';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import PageContainer from 'terraso-web-client/layout/PageContainer';
import rules from 'terraso-web-client/permissions/rules';
import VisualizationMap from 'terraso-web-client/sharedData/visualization/components/Visualization';
import { VisualizationContext } from 'terraso-web-client/sharedData/visualization/visualizationContext';

import theme from 'terraso-web-client/theme';

const SHEET = SheetsJs.utils.aoa_to_sheet([
  ['Latitude', 'Longitude', 'Site'],
  [-2.12, -79.91, 'Valley station'],
  [-2.18, -79.84, 'Ridge station'],
  [-2.24, -79.93, 'River station'],
  [-2.3, -79.8, 'Forest station'],
  [-2.36, -79.87, 'Farm station'],
  [-2.42, -79.76, 'Coast station'],
]);

const FILE_CONTEXT = {
  sheet: SHEET,
  rowCount: 6,
  colCount: 2,
};

const VISUALIZATION_CONFIG = {
  annotateConfig: {
    annotationTitle: 'Site',
    dataPoints: [{ column: 'Site', label: 'Site' }],
  },
  datasetConfig: { latitude: 'Latitude', longitude: 'Longitude' },
  visualizeConfig: {
    shape: 'circle',
    size: 20,
    color: '#FF580D',
    opacity: 80,
  },
  viewportConfig: {
    bounds: {
      southWest: { lat: -2.6, lng: -80.1 },
      northEast: { lat: -1.9, lng: -79.5 },
    },
  },
};

const VisualizationStory = () => {
  const store = useStoryStore();
  useVisualReady();

  return (
    <AppWrappers store={store} theme={theme} permissionsRules={rules}>
      <PageContainer>
        <Typography variant="h1" component="h1" sx={{ mb: 3 }}>
          Visualization
        </Typography>
        <Typography sx={{ mb: 2 }}>
          Sample points from a spreadsheet, rendered by the visualization map
          layer.
        </Typography>
        <VisualizationContext.Provider
          value={{
            visualizationConfig: VISUALIZATION_CONFIG,
            fileContext: FILE_CONTEXT,
            isMapFile: false,
            loadingFile: false,
            useTileset: false,
            geoJsonUrl: null,
          }}
        >
          <VisualizationMap useConfigBounds />
        </VisualizationContext.Provider>
      </PageContainer>
    </AppWrappers>
  );
};

export const Visualization = VisualizationStory;
