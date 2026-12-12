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

const { injectMetaTags } = require('./metaTags');
const { injectMetaTags: injectStoryMapMetaTags } = require('../storyMap/metaTags');

const html = '<head><title>Old</title><meta property="og:title" content="Old"/><meta property="og:image" content="old"/><link rel="canonical" href="old"/></head>';

test('story maps keep existing title and canonical when values are absent', () => {
  expect(injectStoryMapMetaTags(html, {})).toBe(html);
  expect(injectMetaTags(html, {})).toBe('<head><title></title><meta property="og:title" content="" data-rh="true"/><meta property="og:image" content="old"/><link rel="canonical" href=""/></head>');
});

test('story map images escape quotes only; other pages escape HTML characters', () => {
  const image = `https://example.com/?a=1&b='<tag>"`;
  expect(injectStoryMapMetaTags(html, { image })).toContain('content="https://example.com/?a=1&b=&#039;<tag>&quot;"');
  expect(injectMetaTags(html, { title: 'Title', image, canonical: '/page' })).toContain('content="https://example.com/?a=1&amp;b=&#39;&lt;tag&gt;&quot;"');
});

test('story map metadata preserves replacement characters instead of inserting matched HTML', () => {
  const input = '<head><title>Old</title><meta property="og:title" content="Old"/><meta name="description" content="Old"/><meta property="og:description" content="Old"/><meta property="og:image" content="Old"/></head>';
  const metadata = { title: 'Cost $&', description: 'Save $&', image: 'https://example.com/$&', canonical: 'https://example.com/$&' };
  const result = injectStoryMapMetaTags(input, metadata);
  expect(result).toContain('<title>Cost $&amp;</title>');
  expect(result).toContain('property="og:title" content="Cost $&amp;"');
  expect(result).toContain('name="description" content="Save $&amp;"');
  expect(result).toContain('property="og:description" content="Save $&amp;"');
  expect(result).toContain('property="og:image" content="https://example.com/$&"');
  expect(result).toContain('rel="canonical" href="https://example.com/$&amp;"');
});

test('story map metadata retains case-sensitive matching', () => {
  const input = '<head><TITLE>Upper</TITLE><title>Old</title></head>';
  expect(injectStoryMapMetaTags(input, { title: 'New' })).toBe('<head><TITLE>Upper</TITLE><title>New</title></head>');
  expect(injectMetaTags(input, { title: 'New', canonical: '/page' })).toContain('<title>New</title><title>Old</title>');
});

test.each([injectMetaTags, injectStoryMapMetaTags])('replaces canonical links and escapes metadata for either injector', inject => {
  const input = '<head><title>Old</title><meta name="description" content="Old"/><meta property="og:description" content="Old"/><LINK href="old" rel="canonical"><link rel="canonical" href="other"/></HEAD>';
  const result = inject(input, { title: 'A & B', description: 'A < B', canonical: '/?a=1&b=2' });
  expect(result).toBe('<head><title>A &amp; B</title><meta name="description" content="A &lt; B" data-rh="true"/><meta property="og:description" content="A &lt; B" data-rh="true"/><link rel="canonical" href="/?a=1&amp;b=2"/></head>');
});
