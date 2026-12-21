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

// Django SlugFields use these characters when constructing public URLs.
const isSafeSegment = value => /^[a-zA-Z0-9_-]+$/.test(value);
const canonicalUrl = (baseUrl, path) => `${baseUrl.replace(/\/$/, '')}${path}`;
const withOriginalQuery = (path, originalUrl) => {
  const index = originalUrl.indexOf('?');
  return path + (index < 0 ? '' : originalUrl.slice(index));
};

module.exports = { isSafeSegment, canonicalUrl, withOriginalQuery };
