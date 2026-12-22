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

const express = require('express');

const { fetchAllPublishedStoryMaps } = require('./service');
const { buildSitemapXml } = require('./generator');

const router = express.Router();

const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const cacheTtlMs =
  parseInt(process.env.SITEMAP_CACHE_TTL_MS, 10) || DEFAULT_CACHE_TTL_MS;

let cachedXml = null;
let cacheExpiresAt = 0;

const isCacheValid = () => cachedXml !== null && Date.now() < cacheExpiresAt;

const getSitemapXml = async () => {
  if (isCacheValid()) {
    return cachedXml;
  }

  const storyMaps = await fetchAllPublishedStoryMaps();
  const xml = buildSitemapXml(storyMaps);

  cachedXml = xml;
  cacheExpiresAt = Date.now() + cacheTtlMs;

  return xml;
};

router.get('/sitemap.xml', async (req, res) => {
  try {
    const xml = await getSitemapXml();
    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  } catch (error) {
    // Deliberately do not fall through to the SPA catch-all: a sitemap must
    // never be served as HTML, otherwise crawlers may cache an invalid one.
    console.error('Error generating sitemap:', error.message);
    res.status(500).send('Error generating sitemap');
  }
});

const resetSitemapCache = () => {
  cachedXml = null;
  cacheExpiresAt = 0;
};

module.exports = router;
module.exports.resetSitemapCache = resetSitemapCache;
