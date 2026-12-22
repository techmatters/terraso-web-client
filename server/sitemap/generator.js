/*
 * Copyright © 2026 Technology Matters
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

const config = require('../config');

const escapeXml = value =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const getBaseUrl = () => (config.baseUrl || '').replace(/\/+$/, '');

// Matches the frontend route shape in `src/storyMap/storyMapUtils.js`:
// `generateStoryMapUrl` -> `/tools/story-maps/{storyMapId}/{slug}`.
const buildStoryMapUrl = storyMap =>
  `${getBaseUrl()}/tools/story-maps/${storyMap.storyMapId}/${storyMap.slug}`;

// Sitemaps accept a W3C datetime or a plain YYYY-MM-DD date. The backend
// returns a full ISO 8601 timestamp; the date portion is sufficient here.
const getLastModified = storyMap =>
  String(storyMap.updatedAt ?? '').slice(0, 10);

const buildUrlElement = storyMap => {
  const lines = [
    '  <url>',
    `    <loc>${escapeXml(buildStoryMapUrl(storyMap))}</loc>`,
  ];

  const lastModified = getLastModified(storyMap);
  if (lastModified) {
    lines.push(`    <lastmod>${lastModified}</lastmod>`);
  }

  lines.push('  </url>');
  return lines.join('\n');
};

const buildSitemapXml = storyMaps => {
  const urls = storyMaps.map(buildUrlElement).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
    '',
  ].join('\n');
};

module.exports = { buildSitemapXml };
