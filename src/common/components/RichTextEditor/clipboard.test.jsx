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

import { act, fireEvent, render, screen } from 'terraso-web-client/tests/utils';
import { Editor, Transforms } from 'slate';
import { useSlate } from 'slate-react';

import RichTextEditor from 'terraso-web-client/common/components/RichTextEditor';

const paragraph = (text, marks = {}) => ({
  type: 'paragraph',
  children: [{ text, ...marks }],
});
const collection = {
  type: 'media-collection',
  collectionId: 'private-id',
  children: [{ text: '' }],
};
const encode = fragment =>
  window.btoa(encodeURIComponent(JSON.stringify(fragment)));
const clipboard = values => ({
  getData: type => values[type] || '',
  setData: (type, value) => {
    values[type] = value;
  },
  files: [],
  types: Object.keys(values),
});

const setup = async props => {
  let editor;
  const CaptureEditor = () => {
    editor = useSlate();
    return null;
  };
  await render(
    <RichTextEditor
      value={[paragraph('')]}
      customToolbar={<CaptureEditor />}
      {...props}
    />
  );
  return {
    editor,
    paste: async data => {
      await act(async () => {
        Transforms.select(editor, Editor.end(editor, []));
        editor.insertData(clipboard(data));
      });
    },
  };
};

test('ordinary Slate fragments retain formatting instead of using plain text', async () => {
  const { editor, paste } = await setup();
  await paste({
    'application/x-slate-fragment': encode([paragraph('Bold', { bold: true })]),
    'text/plain': 'Bold',
  });
  expect(editor.children).toEqual([paragraph('Bold', { bold: true })]);
});

test.each(['application/x-slate-fragment', 'html-embedded'])(
  'media-bearing %s inserts surrounding text without collection identity',
  async type => {
    const { editor, paste } = await setup();
    const encoded = encode([
      paragraph('Before'),
      collection,
      paragraph('After'),
    ]);
    await paste(
      type === 'html-embedded'
        ? {
            'text/html': `<div data-slate-fragment="${encoded}">Controls</div>`,
          }
        : { 'application/x-slate-fragment': encoded, 'text/plain': 'Controls' }
    );
    expect(
      editor.children.map((node, index) => Editor.string(editor, [index]))
    ).toEqual(['Before', 'After']);
    expect(JSON.stringify(editor.children)).not.toContain('private-id');
    expect(JSON.stringify(editor.children)).not.toContain('Controls');
  }
);

test('media-bearing Slate fragments preserve nested block and inline text boundaries', async () => {
  const { editor, paste } = await setup();
  const encoded = encode([
    {
      type: 'paragraph',
      children: [
        { text: 'See ' },
        {
          type: 'link',
          url: 'https://example.com',
          children: [{ text: 'link' }],
        },
        { text: '.' },
      ],
    },
    {
      type: 'bulleted-list',
      children: [
        {
          type: 'list-item',
          children: [{ type: 'paragraph', children: [{ text: 'One' }] }],
        },
        {
          type: 'list-item',
          children: [{ type: 'paragraph', children: [{ text: 'Two' }] }],
        },
      ],
    },
    collection,
    paragraph('After'),
  ]);
  await paste({
    'application/x-slate-fragment': encoded,
    'text/plain': 'Controls',
  });
  expect(
    editor.children.map((_, index) => Editor.string(editor, [index]))
  ).toEqual(['See link.', 'One', 'Two', 'After']);
});

test('HTML paste removes collection controls but keeps ordinary text', async () => {
  const { editor, paste } = await setup();
  await paste({
    'text/html':
      '<p>Keep</p><div data-story-map-media-collection>Controls</div>',
  });
  expect(Editor.string(editor, [])).toBe('Keep');
});

test('ordinary HTML retains supported formatting', async () => {
  const { editor, paste } = await setup();
  await paste({ 'text/html': '<p><strong>Bold</strong></p>' });
  expect(editor.children).toEqual([paragraph('Bold', { bold: true })]);
});

test('media-only HTML does not insert controls or alter text', async () => {
  const { editor, paste } = await setup({ value: [paragraph('Original')] });
  await paste({
    'text/html': '<div data-story-map-media-collection>Controls</div>',
  });
  expect(editor.children).toEqual([paragraph('Original')]);
});

test('malformed Slate fragments fall back to plain text', async () => {
  const { editor, paste } = await setup();
  await paste({
    'application/x-slate-fragment': 'not-valid-base64!',
    'text/plain': 'Fallback',
  });
  expect(Editor.string(editor, [])).toBe('Fallback');
});

test('copying a selection with a custom void filters the void and keeps rich text', async () => {
  const customBlock = { type: 'custom-block', children: [{ text: '' }] };
  const { editor } = await setup({
    label: 'Editor',
    isCustomVoidElement: node => node.type === 'custom-block',
    value: [
      paragraph('Before', { bold: true }),
      customBlock,
      paragraph('After'),
    ],
  });
  const editable = screen.getByRole('textbox', { name: 'Editor' });
  Object.defineProperty(editable, 'isContentEditable', { value: true });
  const data = clipboard({});
  await act(async () => {
    Transforms.select(editor, {
      anchor: { path: [0, 0], offset: 0 },
      focus: { path: [2, 0], offset: 5 },
    });
    fireEvent.copy(editable, { clipboardData: data });
  });
  expect(data.getData('text/plain')).toBe('Before\nAfter');
  expect(
    JSON.parse(
      decodeURIComponent(
        window.atob(data.getData('application/x-slate-fragment'))
      )
    )
  ).toEqual([paragraph('Before', { bold: true }), paragraph('After')]);
});

test('optional copy and cut handlers receive the event and live editor', async () => {
  const onCopy = jest.fn(() => true);
  const onCut = jest.fn(() => true);
  const { editor } = await setup({
    onCopy,
    onCut,
    label: 'Editor',
    value: [paragraph('Text')],
  });
  const editable = screen.getByRole('textbox', { name: 'Editor' });
  Object.defineProperty(editable, 'isContentEditable', { value: true });
  await act(async () => {
    editable.focus();
    Transforms.select(editor, Editor.range(editor, []));
    const range = document.createRange();
    range.selectNodeContents(screen.getByText('Text'));
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  });
  fireEvent.copy(editable, { clipboardData: clipboard({}) });
  fireEvent.cut(editable, { clipboardData: clipboard({}) });
  expect(onCopy.mock.calls[0][1]).toBe(editor);
  expect(onCut.mock.calls[0][1]).toBe(editor);
  expect(onCopy.mock.calls[0][0].type).toBe('copy');
  expect(onCut.mock.calls[0][0].type).toBe('cut');
});
