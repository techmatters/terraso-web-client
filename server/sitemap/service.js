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
const { fetchWithTimeout } = require('../utils/fetch');

// The `storyMaps` query is public and, for anonymous requests, the backend
// scopes results to published story maps only (see `get_visible_story_maps_queryset`
// in the backend). No authentication or client-side filtering is required.
const PAGE_SIZE = 100;

// Safety cap to avoid an infinite loop if the API ever misbehaves.
const MAX_PAGES = 100;

const PUBLISHED_STORY_MAPS_QUERY = `
  query publishedStoryMaps($first: Int, $after: String) {
    storyMaps(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          storyMapId
          slug
          updatedAt
        }
      }
    }
  }
`;

const fetchPage = async after => {
  const response = await fetchWithTimeout(
    `${config.apiUrl}/graphql/`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: PUBLISHED_STORY_MAPS_QUERY,
        variables: { first: PAGE_SIZE, after },
      }),
    },
    config.apiTimeout
  );

  if (!response.ok) {
    throw new Error(`GraphQL request failed: ${response.status}`);
  }

  const result = await response.json();
  const connection = result.data?.storyMaps;

  if (!connection) {
    throw new Error('Story map listing unavailable');
  }

  return {
    nodes: (connection.edges ?? []).map(edge => edge.node).filter(Boolean),
    pageInfo: connection.pageInfo ?? {},
  };
};

const fetchAllPublishedStoryMaps = async () => {
  const nodes = [];
  let after = null;
  let hasNextPage = true;
  let page = 0;

  while (hasNextPage) {
    if (page >= MAX_PAGES) {
      console.warn(
        `Sitemap: reached the ${MAX_PAGES}-page safety limit; the sitemap may be incomplete.`
      );
      break;
    }

    const result = await fetchPage(after);
    nodes.push(...result.nodes);
    hasNextPage = Boolean(result.pageInfo.hasNextPage);
    after = result.pageInfo.endCursor ?? null;

    // Guard against a malformed cursor: if the API says there are more pages
    // but returns no cursor, stop rather than re-fetching the first page.
    if (hasNextPage && !after) {
      break;
    }

    page += 1;
  }

  return nodes;
};

module.exports = { fetchAllPublishedStoryMaps };
