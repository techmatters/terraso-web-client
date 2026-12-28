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

export const fragmentTextExcluding = (
  fragment,
  exclude,
  isInline = () => false
) => {
  const text = node => {
    if (!node || typeof node !== 'object' || exclude(node)) {
      return '';
    }
    if (typeof node.text === 'string') {
      return node.text;
    }
    if (!Array.isArray(node.children)) {
      return '';
    }
    return node.children.reduce((result, child, index) => {
      const childText = text(child);
      if (index === 0) {
        return childText;
      }
      const previous = node.children[index - 1];
      const previousIsInline =
        typeof previous.text === 'string' || isInline(previous);
      const childIsInline = typeof child.text === 'string' || isInline(child);
      return `${result}${
        previousIsInline || childIsInline ? '' : '\n'
      }${childText}`;
    }, '');
  };

  return fragment
    .filter(node => !exclude(node))
    .map(text)
    .join('\n');
};
