#!/usr/bin/env node
/*
 * Generates the offline basemap assets used by the screenshot regression test gallery:
 *
 *   screenshot-regression-test/public/map/land.geojson
 *   screenshot-regression-test/public/map/graticule-5.geojson
 *   screenshot-regression-test/public/map/graticule-30.geojson
 *   screenshot-regression-test/public/map/style.json
 *   screenshot-regression-test/public/map/terrain.png
 *   screenshot-regression-test/fixtures/map/glyphs-0-255.pbf   (downloaded once, committed)
 *
 * Run with: node scripts/screenshot-regression-test/build-map-fixtures.mjs
 */

import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { PNG } from 'pngjs';
import { feature } from 'topojson-client';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

const mapDir = join(root, 'screenshot-regression-test', 'public', 'map');
const glyphDir = join(root, 'screenshot-regression-test', 'fixtures', 'map');

const GLYPH_URL =
  'https://demotiles.maplibre.org/font/Noto%20Sans%20Regular/0-255.pbf';
const GLYPH_FILE = join(glyphDir, 'glyphs-0-255.pbf');

const PRECISION = 4;
const round = value => Number(value.toFixed(PRECISION));

const roundGeometry = geometry => {
  const walk = coords =>
    typeof coords[0] === 'number'
      ? [round(coords[0]), round(coords[1])]
      : coords.map(walk);
  return { ...geometry, coordinates: walk(geometry.coordinates) };
};

// `pretty` matches what prettier does on commit, so regenerating the fixtures
// does not produce a dirty tree.
const writeJson = (file, value, { pretty = false } = {}) => {
  mkdirSync(dirname(file), { recursive: true });
  const body = pretty
    ? `${JSON.stringify(value, null, 2)}\n`
    : JSON.stringify(value);
  writeFileSync(file, body);
  console.log(`wrote ${file}`);
};

// ---------------------------------------------------------------- land

const buildLand = () => {
  const topoPath = join(root, 'node_modules', 'world-atlas', 'land-110m.json');
  if (!existsSync(topoPath)) {
    throw new Error(
      `Missing ${topoPath}. Run: npm i -D world-atlas topojson-client`
    );
  }
  const topology = JSON.parse(readFileSync(topoPath, 'utf8'));
  const land = feature(topology, topology.objects.land);
  const collection = {
    type: 'FeatureCollection',
    features: land.features.map(f => ({
      type: 'Feature',
      properties: {},
      geometry: roundGeometry(f.geometry),
    })),
  };
  writeJson(join(mapDir, 'land.geojson'), collection);
};

// ---------------------------------------------------------- graticules

const buildGraticule = step => {
  const features = [];
  const dense = step <= 5 ? 2 : 10;

  const latLimit = 85;
  for (let lon = -180; lon <= 180; lon += step) {
    const coordinates = [];
    for (let lat = -latLimit; lat <= latLimit; lat += dense) {
      coordinates.push([round(lon), round(lat)]);
    }
    features.push({
      type: 'Feature',
      properties: { value: lon, axis: 'meridian' },
      geometry: { type: 'LineString', coordinates },
    });
  }

  for (let lat = -80; lat <= 80; lat += step) {
    const coordinates = [];
    for (let lon = -180; lon <= 180; lon += dense) {
      coordinates.push([round(lon), round(lat)]);
    }
    features.push({
      type: 'Feature',
      properties: { value: lat, axis: 'parallel' },
      geometry: { type: 'LineString', coordinates },
    });
  }

  return { type: 'FeatureCollection', features };
};

// ---------------------------------------------------------------- style

const buildStyle = () => ({
  version: 8,
  name: 'Terraso screenshot-regression-test offline basemap',
  glyphs: '/map/glyphs/{fontstack}/{range}.pbf',
  sources: {
    land: { type: 'geojson', data: '/map/land.geojson' },
    grat5: { type: 'geojson', data: '/map/graticule-5.geojson' },
    grat30: { type: 'geojson', data: '/map/graticule-30.geojson' },
  },
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#0b1c2c' },
    },
    {
      id: 'land',
      type: 'fill',
      source: 'land',
      paint: { 'fill-color': '#dfe6e9', 'fill-opacity': 1 },
    },
    {
      id: 'graticule-30',
      type: 'line',
      source: 'grat30',
      paint: {
        'line-color': '#8fa3b0',
        'line-width': 1,
        'line-opacity': 0.5,
      },
    },
    {
      id: 'graticule-5',
      type: 'line',
      source: 'grat5',
      paint: {
        'line-color': '#8fa3b0',
        'line-width': 0.6,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0, 6, 0.35],
      },
    },
  ],
});

// -------------------------------------------------------------- terrain

// A flat 256x256 DEM tile. StoryMap and LandscapeListMap leave the DEM source
// enabled; with pitch 0 the height data is invisible, but the source has to
// resolve through the intercepted TileJSON instead of api.mapbox.com.
const buildTerrain = () => {
  const png = new PNG({ width: 256, height: 256 });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = 128;
    png.data[i + 1] = 128;
    png.data[i + 2] = 128;
    png.data[i + 3] = 255;
  }
  const file = join(mapDir, 'terrain.png');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, PNG.sync.write(png));
  console.log(`wrote ${file}`);
};

// --------------------------------------------------------------- glyphs

const downloadGlyphs = async () => {
  if (existsSync(GLYPH_FILE)) {
    console.log(`glyphs already present at ${GLYPH_FILE}`);
    return;
  }
  mkdirSync(glyphDir, { recursive: true });
  console.log(`downloading glyphs from ${GLYPH_URL}`);
  const response = await fetch(GLYPH_URL);
  if (!response.ok || !response.body) {
    throw new Error(
      `Glyph download failed (${response.status}). See screenshot-regression-test/README.md for alternatives.`
    );
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(GLYPH_FILE));
  console.log(`wrote ${GLYPH_FILE}`);
};

const main = async () => {
  buildLand();
  writeJson(join(mapDir, 'graticule-5.geojson'), buildGraticule(5));
  writeJson(join(mapDir, 'graticule-30.geojson'), buildGraticule(30));
  writeJson(join(mapDir, 'style.json'), buildStyle(), { pretty: true });
  buildTerrain();
  await downloadGlyphs();
};

main().catch(error => {
  console.error(error);
  process.exit(1);
});
