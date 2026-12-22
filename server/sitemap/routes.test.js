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

const request = require('supertest');
const express = require('express');

jest.mock('../config', () => ({
  apiUrl: 'https://api.test.terraso.org',
  baseUrl: 'https://test.terraso.org',
  port: 10000,
  nodeEnv: 'test',
  apiTimeout: 10000,
}));

const sitemapRoutes = require('./routes');

const createTestApp = () => {
  const app = express();
  app.use(sitemapRoutes);
  return app;
};

const pageResponse = (edges, pageInfo) => ({
  ok: true,
  status: 200,
  json: async () => ({
    data: { storyMaps: { pageInfo, edges } },
  }),
});

const storyMapNode = (
  storyMapId,
  slug,
  updatedAt = '2026-01-15T12:00:00.000Z'
) => ({
  node: { storyMapId, slug, updatedAt },
});

describe('Sitemap Routes - Integration Tests', () => {
  let app;
  let originalFetch;

  beforeEach(() => {
    app = createTestApp();
    originalFetch = global.fetch;
    sitemapRoutes.resetSitemapCache();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('GET /sitemap.xml', () => {
    it('returns a valid sitemap with one <url> per published story map', async () => {
      global.fetch = jest
        .fn()
        .mockResolvedValue(
          pageResponse(
            [
              storyMapNode('abc123', 'my-first-story'),
              storyMapNode('def456', 'my-second-story'),
            ],
            { hasNextPage: false, endCursor: null }
          )
        );

      const { text } = await request(app)
        .get('/sitemap.xml')
        .expect(200)
        .expect('Content-Type', /xml/);

      expect(text).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(text).toContain(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
      );
      expect(text).toContain(
        '<loc>https://test.terraso.org/tools/story-maps/abc123/my-first-story</loc>'
      );
      expect(text).toContain(
        '<loc>https://test.terraso.org/tools/story-maps/def456/my-second-story</loc>'
      );
      expect(text).toContain('<lastmod>2026-01-15</lastmod>');
    });

    it('paginates through all pages using the endCursor', async () => {
      const fetch = jest
        .fn()
        .mockResolvedValueOnce(
          pageResponse([storyMapNode('id1', 'page-one-story')], {
            hasNextPage: true,
            endCursor: 'cursor-1',
          })
        )
        .mockResolvedValueOnce(
          pageResponse([storyMapNode('id2', 'page-two-story')], {
            hasNextPage: false,
            endCursor: 'cursor-2',
          })
        );
      global.fetch = fetch;

      const { text } = await request(app).get('/sitemap.xml').expect(200);

      expect(fetch).toHaveBeenCalledTimes(2);

      const [, firstOptions] = fetch.mock.calls[0];
      const [, secondOptions] = fetch.mock.calls[1];

      const firstVariables = JSON.parse(firstOptions.body).variables;
      const secondVariables = JSON.parse(secondOptions.body).variables;

      expect(firstVariables).toEqual({ first: 100, after: null });
      expect(secondVariables).toEqual({ first: 100, after: 'cursor-1' });

      expect(text).toContain('/tools/story-maps/id1/page-one-story');
      expect(text).toContain('/tools/story-maps/id2/page-two-story');
    });

    it('XML-escapes special characters in the URL', async () => {
      global.fetch = jest
        .fn()
        .mockResolvedValue(
          pageResponse([storyMapNode('id1', 'story-with-&-ampersand')], {
            hasNextPage: false,
            endCursor: null,
          })
        );

      const { text } = await request(app).get('/sitemap.xml').expect(200);

      expect(text).toContain(
        '<loc>https://test.terraso.org/tools/story-maps/id1/story-with-&amp;-ampersand</loc>'
      );
    });

    it('omits <lastmod> when updatedAt is missing', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        pageResponse([storyMapNode('id1', 'no-date-story', null)], {
          hasNextPage: false,
          endCursor: null,
        })
      );

      const { text } = await request(app).get('/sitemap.xml').expect(200);

      expect(text).not.toContain('<lastmod>');
    });

    it('caches the response so repeated requests only hit the API once', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        pageResponse([storyMapNode('id1', 'cached-story')], {
          hasNextPage: false,
          endCursor: null,
        })
      );

      await request(app).get('/sitemap.xml').expect(200);
      await request(app).get('/sitemap.xml').expect(200);

      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('returns a 500 (not HTML) when the API is unreachable', async () => {
      global.fetch = jest.fn().mockRejectedValue(new Error('Network error'));

      const { text } = await request(app).get('/sitemap.xml').expect(500);

      expect(text).not.toContain('<html');
    });

    it('returns a valid, empty sitemap when there are no published story maps', async () => {
      global.fetch = jest
        .fn()
        .mockResolvedValue(
          pageResponse([], { hasNextPage: false, endCursor: null })
        );

      const { text } = await request(app).get('/sitemap.xml').expect(200);

      expect(text).toContain(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
      );
      expect(text).not.toContain('<loc>');
    });

    it('returns a 500 when the API response is malformed', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: {} }),
      });

      await request(app).get('/sitemap.xml').expect(500);
    });

    it('returns a 500 when the GraphQL API returns a non-200 status', async () => {
      global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 502 });

      await request(app).get('/sitemap.xml').expect(500);
    });

    it('stops paginating when hasNextPage is true but no endCursor is returned', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        pageResponse([storyMapNode('id1', 'only-story')], {
          hasNextPage: true,
          endCursor: null,
        })
      );

      const { text } = await request(app).get('/sitemap.xml').expect(200);

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(text.match(/<loc>/g) ?? []).toHaveLength(1);
    });

    it('parses the real Relay envelope returned by the production API', async () => {
      // Shape captured from api.terraso.org: camelCase fields, a Relay
      // pageInfo, plus fields (totalCount, title, isPublished) the sitemap
      // intentionally ignores.
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            storyMaps: {
              totalCount: 265,
              pageInfo: {
                hasNextPage: false,
                endCursor: 'YXJyYXljb25uZWN0aW9uOjk5',
              },
              edges: [
                {
                  node: {
                    storyMapId: '3tlzj2i',
                    slug: 'rocky-hill-sustainability',
                    isPublished: true,
                    publishedAt: '2025-12-03T14:59:00.005715+00:00',
                    updatedAt: '2025-12-03T14:59:00.010646+00:00',
                    title: 'Rocky Hill Sustainability',
                  },
                },
              ],
            },
          },
        }),
      });

      const { text } = await request(app).get('/sitemap.xml').expect(200);

      expect(text).toContain(
        '<loc>https://test.terraso.org/tools/story-maps/3tlzj2i/rocky-hill-sustainability</loc>'
      );
      expect(text).toContain('<lastmod>2025-12-03</lastmod>');
    });

    it('requests the exact fields that exist in the backend schema', async () => {
      const fetch = jest
        .fn()
        .mockResolvedValue(
          pageResponse([], { hasNextPage: false, endCursor: null })
        );
      global.fetch = fetch;

      await request(app).get('/sitemap.xml').expect(200);

      const [, options] = fetch.mock.calls[0];
      const { query } = JSON.parse(options.body);

      for (const field of [
        'storyMaps',
        'first',
        'after',
        'pageInfo',
        'hasNextPage',
        'endCursor',
        'edges',
        'storyMapId',
        'slug',
        'updatedAt',
      ]) {
        expect(query).toContain(field);
      }
    });
  });
});
