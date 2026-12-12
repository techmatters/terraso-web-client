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

const escape = require('lodash/fp/escape');

const removeCanonicalLinks = html =>
  html.replace(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*\/?\s*>/gi, '');

const injectMetaTags = (html, { title, description, image, canonical }, options = {}) => {
  const { preserveMissing = false, caseSensitive = false, escapeImage = escape } = options;
  const replace = (source, pattern, tag) => {
    const matchingPattern = caseSensitive
      ? new RegExp(pattern.source, pattern.flags.replace('i', ''))
      : pattern;
    return source.replace(matchingPattern, () => tag);
  };
  let result = html;
  if (title || !preserveMissing) {
    result = replace(result, /<title>[^<]*<\/title>/i, `<title>${escape(title)}</title>`);
    result = replace(result, /<meta(?=[^>]*\bproperty="og:title")[^>]*>/gi,
      `<meta property="og:title" content="${escape(title)}" data-rh="true"/>`);
  }
  if (description) {
    result = replace(result, /<meta(?=[^>]*\bname="description")[^>]*>/gi,
      `<meta name="description" content="${escape(description)}" data-rh="true"/>`);
    result = replace(result, /<meta(?=[^>]*\bproperty="og:description")[^>]*>/gi,
      `<meta property="og:description" content="${escape(description)}" data-rh="true"/>`);
  }
  if (image) {
    result = replace(result, /<meta(?=[^>]*\bproperty="og:image")[^>]*>/gi,
      `<meta property="og:image" content="${escapeImage(image)}" data-rh="true"/>`);
  }
  if (!canonical && preserveMissing) {
    return result;
  }
  return removeCanonicalLinks(result).replace(/<\/head>/i, () =>
    `<link rel="canonical" href="${escape(canonical)}"/></head>`);
};

module.exports = { injectMetaTags, removeCanonicalLinks };
