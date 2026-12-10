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

import Cookies from 'js-cookie';
import _ from 'lodash/fp';
import { setAPIConfig } from 'terraso-client-shared/config';
import type { Severity } from 'terraso-client-shared/monitoring/logger';

export const TERRASO_ENV = import.meta.env.ENV || 'development';

export const TERRASO_API_URL =
  import.meta.env.REACT_APP_TERRASO_API_URL ||
  `http://${window.location.hostname}:8000`;

export const REACT_APP_BASE_URL =
  import.meta.env.REACT_APP_BASE_URL ||
  `http://${window.location.hostname}:3000`;

export const GRAPHQL_ENDPOINT = 'graphql/';

const CONFIGURED_COOKIES_DOMAIN = import.meta.env.REACT_APP_COOKIES_DOMAIN;

export const COOKIES_DOMAIN =
  CONFIGURED_COOKIES_DOMAIN || window.location.hostname;

export const getCookieDomainForHost = (
  hostname: string,
  cookieDomain = CONFIGURED_COOKIES_DOMAIN
) => {
  if (!cookieDomain) {
    return undefined;
  }

  const normalizedHostname = hostname.toLowerCase();
  const normalizedCookieDomain = cookieDomain.replace(/^\./, '').toLowerCase();

  return normalizedHostname === normalizedCookieDomain ||
    normalizedHostname.endsWith(`.${normalizedCookieDomain}`)
    ? cookieDomain
    : undefined;
};

// 30 days expiration for both access and refresh tokens, since refresh token rotation is implemented on the backend
const COOKIES_PARAMS = { path: '/', expires: 30 };

export const createTokenStorage = (
  getHostname: () => string,
  configuredCookieDomain?: string
) => ({
  getToken: Cookies.get,
  removeToken: (name: string) => {
    Cookies.remove(name, COOKIES_PARAMS);
    Cookies.remove(name, {
      domain: configuredCookieDomain || getHostname(),
      ...COOKIES_PARAMS,
    });
  },
  setToken: (name: string, token: string) => {
    Cookies.remove(name, COOKIES_PARAMS);
    const cookieDomain = getCookieDomainForHost(
      getHostname(),
      configuredCookieDomain
    );
    Cookies.set(name, token, {
      ...(cookieDomain ? { domain: cookieDomain } : {}),
      ...COOKIES_PARAMS,
    });
  },
});

export const SENTRY_DSN = import.meta.env.REACT_APP_SENTRY_DSN || '';

export const SENTRY_ENABLED =
  import.meta.env.REACT_APP_SENTRY_ENABLED === 'true' || false;

setAPIConfig({
  terrasoAPIURL: TERRASO_API_URL,
  graphQLEndpoint: GRAPHQL_ENDPOINT,
  tokenStorage: createTokenStorage(
    () => window.location.hostname,
    CONFIGURED_COOKIES_DOMAIN
  ),
  logger: (severity: Severity, ...args) => console.log(...args),
});

export const WAIT_FOR_TIMEOUT =
  import.meta.env.REACT_APP_WAIT_FOR_TIMEOUT || 3000;

export const JEST_TEST_TIMEOUT =
  import.meta.env.REACT_APP_JEST_TEST_TIMEOUT || 15000;

export const AXE_TEST_TIMEOUT =
  import.meta.env.REACT_APP_AXE_TEST_TIMEOUT || 20000;

export const GEOJSON_MAX_SIZE =
  import.meta.env.REACT_APP_GEOJSON_MAX_SIZE || 10000000; // 10 MB

export const SHARED_DATA_MAX_SIZE =
  import.meta.env.REACT_APP_SHARED_DATA_MAX_SIZE || 50000000; // 50 MB

export const SHARED_DATA_MAX_FILES =
  import.meta.env.REACT_APP_SHARED_DATA_MAX_FILES || 20;

export const MAX_DESCRIPTION_LENGTH = 600;

export const MAP_DATA_ACCEPTED_TYPES_NAMES = [
  'GeoJSON',
  'GPX',
  'KML',
  'KMZ',
  'ESRI Shapefile',
];

const getTypesExtensions = (types: Record<string, string[]>) =>
  Object.values(types)
    .flat()
    .map(ext => ext.substr(1))
    .sort();

const getNumberEnv = (value: string | undefined, fallback: number) => {
  if (value == null || value.trim() === '') {
    return fallback;
  }

  const parsedValue = Number(value);

  return Number.isInteger(parsedValue) && parsedValue > 0
    ? parsedValue
    : fallback;
};

export const MAP_DATA_ACCEPTED_TYPES = {
  'application/geo+json': ['.geojson'],
  'application/gpx': ['.gpx'],
  'application/vnd.google-earth.kml+xml': ['.kml'],
  'application/vnd.google-earth.kmz': ['.kmz'],
  'application/zip': ['.zip'],
};

export const MAP_DATA_ACCEPTED_EXTENSIONS = getTypesExtensions(
  MAP_DATA_ACCEPTED_TYPES
);

export const DATA_SET_ACCEPTED_TYPES = {
  'text/csv': ['.csv'],
  'application/vnd.ms-excel': ['.xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': [
    '.xlsx',
  ],
};

export const DATA_SET_ACCEPTED_EXTENSIONS = getTypesExtensions(
  DATA_SET_ACCEPTED_TYPES
);

export const MAP_LAYER_ACCEPTED_EXTENSIONS = [
  ...MAP_DATA_ACCEPTED_EXTENSIONS,
  ...DATA_SET_ACCEPTED_EXTENSIONS,
];

export const MAP_LAYER_ACCEPTED_TYPES = {
  ...MAP_DATA_ACCEPTED_TYPES,
  ...DATA_SET_ACCEPTED_TYPES,
};

export const DOCUMENT_ACCEPTED_TYPES = {
  'application/msword': ['.doc'],
  'application/pdf': ['.pdf'],
  'application/vnd.ms-powerpoint': ['.ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': [
    '.pptx',
  ],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [
    '.docx',
  ],
  'application/json': ['.json'],
};

export const PROFILE_IMAGE_ACCEPTED_TYPES = {
  'image/jpeg': ['.jpg', '.jpeg'],
};

export const MEDIA_ACCEPTED_TYPES = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
};

export const MAP_CONTENT_TYPE_BY_EXTENSION = _.flow(
  _.keys,
  _.flatMap((contentType: string) =>
    (MAP_DATA_ACCEPTED_TYPES as Record<string, string[]>)[contentType].map(
      (ext: string) => [ext, contentType]
    )
  ),
  _.fromPairs
)(MAP_DATA_ACCEPTED_TYPES);

export const SHARED_DATA_ACCEPTED_TYPES = _.flow(
  _.flatMap(_.toPairs),
  _.groupBy(([contentType, _]) => contentType),
  _.mapValues(_.flatMap(([_, extensions]) => extensions))
)([
  DOCUMENT_ACCEPTED_TYPES,
  DATA_SET_ACCEPTED_TYPES,
  MAP_DATA_ACCEPTED_TYPES,
  MEDIA_ACCEPTED_TYPES,
]);

export const SHARED_DATA_ACCEPTED_EXTENSIONS = getTypesExtensions(
  SHARED_DATA_ACCEPTED_TYPES
);

export const PROFILE_IMAGE_ACCEPTED_EXTENSIONS = getTypesExtensions(
  PROFILE_IMAGE_ACCEPTED_TYPES
);

export const HUBSPOT_FORMS = {
  region: import.meta.env.REACT_APP_HUBSPOT_FORMS_REGION || 'na1',
  portalId: import.meta.env.REACT_APP_HUBSPOT_FORMS_PORTAL_ID,
  contactForm: {
    'en-US': import.meta.env.REACT_APP_HUBSPOT_FORMS_CONTACT_FORM_EN,
    'es-ES': import.meta.env.REACT_APP_HUBSPOT_FORMS_CONTACT_FORM_ES,
  },
};

export const PLAUSIBLE_DOMAIN = import.meta.env.REACT_APP_PLAUSIBLE_DOMAIN;

export const LANDSCAPE_PROFILE_IMAGE_MAX_SIZE =
  import.meta.env.REACT_APP_LANDSCAPE_PROFILE_IMAGE_MAX_SIZE || 10000000; // 10 MB

// List of livelihoods that, if selected, will show the agricultural production method field
export const AGRICULTURAL_PRODUCTION_METHOD_LIVELIHOODS = import.meta.env
  .REACT_APP_AGRICULTURAL_PRODUCTION_METHOD_LIVELIHOODS || [
  'Cattle and livestock farming',
  'Crop farming',
];

export const MAPBOX_ACCESS_TOKEN = import.meta.env
  .REACT_APP_MAPBOX_ACCESS_TOKEN;
export const MAPBOX_STYLE_DEFAULT =
  import.meta.env.REACT_APP_MAPBOX_STYLE_DEFAULT ||
  'mapbox://styles/mapbox/satellite-v9';
export const MAPBOX_PROJECTION_DEFAULT =
  import.meta.env.REACT_APP_MAPBOX_PROJECTION_DEFAULT || 'globe';
export const MAPBOX_LANDSCAPE_DIRECTORY_STYLE =
  import.meta.env.REACT_APP_MAPBOX_LANDSCAPE_DIRECTORY_STYLE ||
  MAPBOX_STYLE_DEFAULT;

// Drops terrain, the sky layer and fog. Used by the screenshot regression test:
// the atmosphere is animated and dithers between otherwise identical frames.
export const MAPBOX_DISABLE_EFFECTS =
  import.meta.env.REACT_APP_MAPBOX_DISABLE_EFFECTS === 'true';

export const STORY_MAP_MEDIA_MAX_SIZE = 10000000; // 10 MB
export const STORY_MAP_FEATURED_IMAGE_RECOMMENDED_DIMENSIONS = {
  width: getNumberEnv(
    import.meta.env.REACT_APP_STORY_MAP_FEATURED_IMAGE_RECOMMENDED_WIDTH,
    1200
  ),
  height: getNumberEnv(
    import.meta.env.REACT_APP_STORY_MAP_FEATURED_IMAGE_RECOMMENDED_HEIGHT,
    630
  ),
};

export const STORY_MAP_IMAGE_ACCEPTED_TYPES = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif'],
  'image/webp': ['.webp'],
};

export const STORY_MAP_IMAGE_ACCEPTED_EXTENSIONS = getTypesExtensions(
  STORY_MAP_IMAGE_ACCEPTED_TYPES
);

export const STORY_MAP_MEDIA_ACCEPTED_TYPES = {
  ...STORY_MAP_IMAGE_ACCEPTED_TYPES,
  'audio/mpeg': ['.mp3'],
  'audio/wav': ['.wav'],
  'audio/aac': ['.aac'],
  'video/mpeg': ['.mp4'],
};

export const STORY_MAP_MEDIA_ACCEPTED_EXTENSIONS = getTypesExtensions(
  STORY_MAP_MEDIA_ACCEPTED_TYPES
);
export const STORY_MAP_AUTO_SAVE_DEBOUNCE = 1500; // 1.5 seconds
