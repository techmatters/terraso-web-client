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

jest.mock('../config', () => ({
  baseUrl: 'https://app.terraso.org/',
}));

const { buildSitemapXml } = require('./generator');

describe('buildSitemapXml', () => {
  it('returns a valid empty sitemap for no story maps', () => {
    const xml = buildSitemapXml([]);

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    );
    expect(xml).not.toContain('<url>');
  });

  it('strips a trailing slash from the base URL', () => {
    const xml = buildSitemapXml([
      { storyMapId: 'abc', slug: 'story', updatedAt: '2026-01-01T00:00:00Z' },
    ]);

    expect(xml).toContain(
      '<loc>https://app.terraso.org/tools/story-maps/abc/story</loc>'
    );
    expect(xml).not.toContain('terraso.org//');
  });

  it('escapes XML special characters', () => {
    const xml = buildSitemapXml([
      {
        storyMapId: 'a<b&c',
        slug: 'story>with<chars',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);

    expect(xml).toContain('a&lt;b&amp;c');
    expect(xml).toContain('story&gt;with&lt;chars');
  });

  it('omits lastmod when updatedAt is missing', () => {
    const xml = buildSitemapXml([
      { storyMapId: 'abc', slug: 'story', updatedAt: null },
    ]);

    expect(xml).not.toContain('<lastmod>');
  });

  it('uses only the date portion of updatedAt', () => {
    const xml = buildSitemapXml([
      {
        storyMapId: 'abc',
        slug: 'story',
        updatedAt: '2026-11-02T19:05:56.000Z',
      },
    ]);

    expect(xml).toContain('<lastmod>2026-11-02</lastmod>');
  });
});
